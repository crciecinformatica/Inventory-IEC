import type { Prisma } from '@prisma/client'
import { prismaComExcluidos, TABELAS_COM_EXCLUSAO_LOGICA } from '@/lib/prisma'
import { religarSetor, type DesvinculoEmLote } from '@/lib/setores'

export type TabelaComExclusao = (typeof TABELAS_COM_EXCLUSAO_LOGICA)[number]

export function ehTabelaComExclusao(valor: unknown): valor is TabelaComExclusao {
  return typeof valor === 'string' && (TABELAS_COM_EXCLUSAO_LOGICA as readonly string[]).includes(valor)
}

type TabelaAlocacao = 'alocacoes_maquinas' | 'alocacoes_notebooks' | 'alocacoes_aparelhos' | 'alocacoes_ramais' | 'alocacoes_monitores'

/** Como cada tabela de alocação liga o dispositivo ao "dono" (colaborador ou máquina). */
const ALOCACAO: Record<TabelaAlocacao, { dispositivo: string; tabelaDispositivo: TabelaComExclusao; dono: string; tabelaDono: TabelaComExclusao }> = {
  alocacoes_maquinas:  { dispositivo: 'maquina_id',  tabelaDispositivo: 'maquinas',  dono: 'colaborador_id', tabelaDono: 'colaboradores' },
  alocacoes_notebooks: { dispositivo: 'notebook_id', tabelaDispositivo: 'notebooks', dono: 'colaborador_id', tabelaDono: 'colaboradores' },
  alocacoes_aparelhos: { dispositivo: 'aparelho_id', tabelaDispositivo: 'aparelhos', dono: 'colaborador_id', tabelaDono: 'colaboradores' },
  alocacoes_ramais:    { dispositivo: 'ramal_id',    tabelaDispositivo: 'ramais',    dono: 'colaborador_id', tabelaDono: 'colaboradores' },
  alocacoes_monitores: { dispositivo: 'monitor_id',  tabelaDispositivo: 'monitores', dono: 'maquina_id',     tabelaDono: 'maquinas' },
}

/** Quais alocações ativas apontam para um registro de cada tabela. */
const ALOCACOES_DE: Record<TabelaComExclusao, Array<{ tabela: TabelaAlocacao; campo: string }>> = {
  colaboradores: [
    { tabela: 'alocacoes_maquinas', campo: 'colaborador_id' },
    { tabela: 'alocacoes_notebooks', campo: 'colaborador_id' },
    { tabela: 'alocacoes_aparelhos', campo: 'colaborador_id' },
    { tabela: 'alocacoes_ramais', campo: 'colaborador_id' },
  ],
  maquinas: [
    { tabela: 'alocacoes_maquinas', campo: 'maquina_id' },
    { tabela: 'alocacoes_monitores', campo: 'maquina_id' },
  ],
  notebooks: [{ tabela: 'alocacoes_notebooks', campo: 'notebook_id' }],
  aparelhos: [{ tabela: 'alocacoes_aparelhos', campo: 'aparelho_id' }],
  ramais: [{ tabela: 'alocacoes_ramais', campo: 'ramal_id' }],
  monitores: [{ tabela: 'alocacoes_monitores', campo: 'monitor_id' }],
  impressoras: [],
  racks: [],
  // Setor não tem alocações: a exclusão dele (lib/setores.ts) desvincula os itens em lote.
  setores: [],
}

type Emprestimo = {
  notebook_id: string
  emprestado: boolean
  emprestado_colaborador_id: string | null
  emprestado_desde: string | Date | null
  emprestado_setor_id: string | null
  emprestado_obs: string | null
}

/** O que a exclusão desfez, gravado em excluido_snapshot para a restauração refazer. */
interface SnapshotExclusao {
  /** Por que foi excluído (obrigatório na interface). */
  justificativa?: string | null
  alocacoes: Array<{ tabela: TabelaAlocacao; id: string }>
  emprestimos: Emprestimo[]
  /**
   * Monitores: codigo_interno e patrimonio são UNIQUE. Na exclusão eles são
   * liberados (viram null) para um monitor novo poder usar o mesmo código; os
   * valores originais ficam aqui e voltam na restauração se ainda estiverem livres.
   */
  codigos?: { codigo_interno: string | null; patrimonio: string | null }
  /** Setores: o que foi desvinculado na exclusão, para religar na restauração. */
  lote?: DesvinculoEmLote
  /** Setores: o nome é liberado na exclusão (ganha um sufixo); o original volta na restauração se estiver livre. */
  nome_original?: string
}

type Tx = Prisma.TransactionClient
// Os delegates variam por tabela; o acesso dinâmico precisa deste tipo mínimo.
type Delegate = {
  findMany(args: unknown): Promise<Array<Record<string, unknown>>>
  findFirst(args: unknown): Promise<Record<string, unknown> | null>
  count(args: unknown): Promise<number>
  update(args: unknown): Promise<unknown>
  updateMany(args: unknown): Promise<{ count: number }>
}
const tabela = (tx: Tx, nome: string) => (tx as unknown as Record<string, Delegate>)[nome]

/**
 * Manda um registro para a lixeira (exclusão lógica), numa transação:
 * 1. encerra o que ainda está ativo e aponta para ele (alocações; para colaborador,
 *    também os notebooks emprestados a ele), para nenhuma tela mostrar uma alocação
 *    ativa ligada a algo invisível;
 * 2. guarda em excluido_snapshot exatamente o que foi encerrado;
 * 3. grava excluido_em/excluido_por. A linha continua no banco, então o histórico
 *    segue resolvendo.
 *
 * Retorna false se o registro não existe ou já estava na lixeira.
 */
/** Justificativa mínima exigida para excluir. */
export const JUSTIFICATIVA_MIN = 5

/** Lê e valida a justificativa do corpo do DELETE. Retorna null se faltar/curta. */
export async function lerJustificativa(request: Request) {
  const body = await request.json().catch(() => null) as { justificativa?: unknown } | null
  const texto = typeof body?.justificativa === 'string' ? body.justificativa.trim() : ''
  return texto.length >= JUSTIFICATIVA_MIN ? texto.slice(0, 1000) : null
}

export function justificativaObrigatoria() {
  return Response.json({ error: `Informe a justificativa da exclusão (mínimo ${JUSTIFICATIVA_MIN} caracteres).` }, { status: 400 })
}

export async function excluirLogicamente(nome: TabelaComExclusao, id: string, excluidoPor: string | null, justificativa: string | null = null) {
  return prismaComExcluidos.$transaction(async tx => {
    const existe = await tabela(tx, nome).count({ where: { id, excluido_em: null } })
    if (existe === 0) return false

    const agora = new Date()
    const snapshot: SnapshotExclusao = { justificativa, alocacoes: [], emprestimos: [] }

    for (const { tabela: tabelaAlocacao, campo } of ALOCACOES_DE[nome]) {
      const ativas = await tabela(tx, tabelaAlocacao).findMany({ where: { [campo]: id, ativo: true }, select: { id: true } })
      if (ativas.length === 0) continue
      const ids = ativas.map(row => String(row.id))
      await tabela(tx, tabelaAlocacao).updateMany({ where: { id: { in: ids } }, data: { ativo: false, data_fim: agora } })
      snapshot.alocacoes.push(...ids.map(alocacaoId => ({ tabela: tabelaAlocacao, id: alocacaoId })))
    }

    if (nome === 'colaboradores') {
      const emprestados = await tx.notebooks.findMany({
        where: { emprestado_colaborador_id: id },
        select: { id: true, emprestado: true, emprestado_colaborador_id: true, emprestado_desde: true, emprestado_setor_id: true, emprestado_obs: true },
      })
      for (const { id: notebookId, ...campos } of emprestados) {
        snapshot.emprestimos.push({ notebook_id: notebookId, ...campos })
      }
      if (emprestados.length > 0) {
        await tx.notebooks.updateMany({
          where: { id: { in: emprestados.map(notebook => notebook.id) } },
          data: { emprestado: false, emprestado_colaborador_id: null, emprestado_desde: null, emprestado_setor_id: null, emprestado_obs: null },
        })
      }
    }

    const liberarCodigos: Record<string, null> = {}
    if (nome === 'monitores') {
      const monitor = await tx.monitores.findFirst({ where: { id }, select: { codigo_interno: true, patrimonio: true } })
      snapshot.codigos = { codigo_interno: monitor?.codigo_interno ?? null, patrimonio: monitor?.patrimonio ?? null }
      liberarCodigos.codigo_interno = null
      liberarCodigos.patrimonio = null
    }

    await tabela(tx, nome).update({
      where: { id },
      data: { ...liberarCodigos, excluido_em: agora, excluido_por: excluidoPor, excluido_snapshot: snapshot },
    })
    return true
  })
}

export interface ResultadoRestauracao {
  ok: boolean
  alocacoesRestauradas: number
  emprestimosRestaurados: number
  /** Setores: itens que voltaram para o setor (os que ainda estavam sem setor). */
  itensReligados?: number
  /** O que não deu para refazer, e por quê (vai para o log). */
  ignorados: string[]
}

/**
 * Tira um registro da lixeira e refaz o que a exclusão desfez: reativa as alocações
 * e os empréstimos guardados no snapshot. Uma alocação só volta se o outro lado
 * (colaborador/dispositivo/máquina) não estiver na lixeira e o dispositivo não
 * tiver sido alocado para outro destino nesse meio-tempo; senão entra em `ignorados`.
 */
export async function restaurarRegistro(nome: TabelaComExclusao, id: string): Promise<ResultadoRestauracao> {
  return prismaComExcluidos.$transaction(async tx => {
    const registro = await tabela(tx, nome).findFirst({ where: { id, excluido_em: { not: null } }, select: { id: true, excluido_snapshot: true } })
    if (!registro) return { ok: false, alocacoesRestauradas: 0, emprestimosRestaurados: 0, ignorados: [] }

    const snapshot = (registro.excluido_snapshot ?? { alocacoes: [], emprestimos: [] }) as SnapshotExclusao
    const ignorados: string[] = []
    let alocacoesRestauradas = 0
    let emprestimosRestaurados = 0

    const codigosDeVolta: Record<string, string> = {}
    if (nome === 'monitores' && snapshot.codigos) {
      for (const campo of ['codigo_interno', 'patrimonio'] as const) {
        const valor = snapshot.codigos[campo]
        if (!valor) continue
        const emUso = await tx.monitores.count({ where: { [campo]: valor, id: { not: id } } })
        if (emUso > 0) ignorados.push(`monitores: ${campo === 'patrimonio' ? 'patrimônio' : 'código interno'} "${valor}" já pertence a outro monitor`)
        else codigosDeVolta[campo] = valor
      }
    }

    if (nome === 'setores' && snapshot.nome_original) {
      const emUso = await tx.setores.count({ where: { nome: snapshot.nome_original, id: { not: id } } })
      if (emUso > 0) ignorados.push(`setores: o nome "${snapshot.nome_original}" já pertence a outro setor; o setor voltou com o nome da lixeira`)
      else codigosDeVolta.nome = snapshot.nome_original
    }

    await tabela(tx, nome).update({ where: { id }, data: { ...codigosDeVolta, excluido_em: null, excluido_por: null, excluido_snapshot: null } })

    if (nome === 'setores' && snapshot.lote) {
      const religado = await religarSetor(tx, id, snapshot.lote)
      ignorados.push(...religado.ignorados)
      return { ok: true, alocacoesRestauradas: religado.alocacoes, emprestimosRestaurados: religado.emprestimos, itensReligados: religado.itens, ignorados }
    }

    for (const ref of snapshot.alocacoes ?? []) {
      const regra = ALOCACAO[ref.tabela]
      if (!regra) continue
      const alocacao = await tabela(tx, ref.tabela).findFirst({ where: { id: ref.id } })
      if (!alocacao || alocacao.ativo === true) continue

      const dispositivoId = alocacao[regra.dispositivo] as string | null
      const donoId = alocacao[regra.dono] as string | null
      const dispositivoNaLixeira = dispositivoId
        ? await tabela(tx, regra.tabelaDispositivo).count({ where: { id: dispositivoId, excluido_em: { not: null } } })
        : 1
      const donoNaLixeira = donoId
        ? await tabela(tx, regra.tabelaDono).count({ where: { id: donoId, excluido_em: { not: null } } })
        : 0
      if (dispositivoNaLixeira || donoNaLixeira) {
        ignorados.push(`${ref.tabela}: o outro lado da alocação está na lixeira`)
        continue
      }
      const ocupado = await tabela(tx, ref.tabela).count({ where: { [regra.dispositivo]: dispositivoId, ativo: true, id: { not: ref.id } } })
      if (ocupado > 0) {
        ignorados.push(`${ref.tabela}: o dispositivo foi alocado para outro destino depois da exclusão`)
        continue
      }
      await tabela(tx, ref.tabela).update({ where: { id: ref.id }, data: { ativo: true, data_fim: null } })
      alocacoesRestauradas += 1
    }

    for (const { notebook_id, ...campos } of snapshot.emprestimos ?? []) {
      const livre = await tx.notebooks.count({ where: { id: notebook_id, excluido_em: null, emprestado: false } })
      if (!livre) {
        ignorados.push('notebooks: o notebook foi emprestado de novo ou está na lixeira')
        continue
      }
      await tx.notebooks.update({
        where: { id: notebook_id },
        data: { ...campos, emprestado_desde: campos.emprestado_desde ? new Date(campos.emprestado_desde) : null },
      })
      emprestimosRestaurados += 1
    }

    return { ok: true, alocacoesRestauradas, emprestimosRestaurados, ignorados }
  })
}
