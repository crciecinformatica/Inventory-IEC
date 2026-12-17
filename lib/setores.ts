import type { Prisma } from '@prisma/client'
import { prismaComExcluidos } from '@/lib/prisma'

type Tx = Prisma.TransactionClient

/** Tabelas de inventário que pertencem a um setor pelo campo `setor_id`. */
export const TABELAS_DO_SETOR = [
  'colaboradores',
  'maquinas',
  'notebooks',
  'aparelhos',
  'impressoras',
  'ramais',
  'racks',
] as const

export type TabelaDoSetor = (typeof TABELAS_DO_SETOR)[number]

export interface ResumoVinculos {
  /** Itens com setor_id = este setor, por tabela (inclui os que estão na lixeira). */
  itens: Record<TabelaDoSetor, number>
  /** Notebooks emprestados para o setor. */
  emprestimos: number
  /** Monitores com alocação ativa direto no setor. */
  monitores: number
  total: number
}

type DelegateSetor = {
  findMany(args: unknown): Promise<Array<{ id: string }>>
  count(args: unknown): Promise<number>
  updateMany(args: unknown): Promise<{ count: number }>
}
const delegate = (tx: Tx | typeof prismaComExcluidos, nome: TabelaDoSetor) =>
  (tx as unknown as Record<string, DelegateSetor>)[nome]

/** Quantos itens estão ligados ao setor (para o aviso antes de desativar/excluir). */
export async function contarVinculosDoSetor(setorId: string): Promise<ResumoVinculos> {
  const db = prismaComExcluidos
  const contagens = await Promise.all(
    TABELAS_DO_SETOR.map(nome => delegate(db, nome).count({ where: { setor_id: setorId } })),
  )
  const itens = Object.fromEntries(TABELAS_DO_SETOR.map((nome, i) => [nome, contagens[i]])) as Record<TabelaDoSetor, number>
  const [emprestimos, monitores] = await Promise.all([
    db.notebooks.count({ where: { emprestado_setor_id: setorId } }),
    db.alocacoes_monitores.count({ where: { setor_id: setorId, ativo: true } }),
  ])
  return { itens, emprestimos, monitores, total: contagens.reduce((a, b) => a + b, 0) + emprestimos + monitores }
}

/** O que um processo em lote tirou do setor (vai inteiro para um único registro de auditoria). */
export interface DesvinculoEmLote {
  /** IDs por tabela que ficaram sem setor. */
  itens: Partial<Record<TabelaDoSetor, string[]>>
  /** Notebooks cujo empréstimo ao setor foi encerrado. */
  emprestimos_encerrados: string[]
  /** Notebooks emprestados a um colaborador que só perderam a referência ao setor. */
  emprestimos_sem_setor: string[]
  /** Alocações de monitor no setor que foram encerradas. */
  alocacoes_monitores_encerradas: string[]
  /** Como estavam os empréstimos encerrados (só no snapshot da lixeira, não na auditoria). */
  emprestimos_detalhes?: Array<{ notebook_id: string; emprestado_desde: string | null; emprestado_obs: string | null }>
  total: number
}

/**
 * Tira do setor tudo o que está ligado a ele, sem excluir nenhum item:
 * - colaboradores, máquinas, notebooks, aparelhos, impressoras, ramais e racks
 *   ficam sem setor (setor_id = null), inclusive os que estão na lixeira;
 * - notebook emprestado ao setor (sem colaborador) tem o empréstimo encerrado;
 *   emprestado a um colaborador, só perde a referência ao setor;
 * - alocação de monitor direto no setor é encerrada.
 * Não grava auditoria item a item: quem chama registra um único "Processo em
 * lote" com o retorno. Roda dentro da transação de quem chama.
 */
export async function desvincularItensDoSetor(tx: Tx, setorId: string): Promise<DesvinculoEmLote> {
  const resultado: DesvinculoEmLote = {
    itens: {},
    emprestimos_encerrados: [],
    emprestimos_sem_setor: [],
    alocacoes_monitores_encerradas: [],
    total: 0,
  }

  for (const nome of TABELAS_DO_SETOR) {
    const itens = await delegate(tx, nome).findMany({ where: { setor_id: setorId }, select: { id: true } })
    if (itens.length === 0) continue
    await delegate(tx, nome).updateMany({ where: { setor_id: setorId }, data: { setor_id: null } })
    resultado.itens[nome] = itens.map(item => item.id)
    resultado.total += itens.length
  }

  const emprestados = await tx.notebooks.findMany({
    where: { emprestado_setor_id: setorId },
    select: { id: true, emprestado_colaborador_id: true, emprestado_desde: true, emprestado_obs: true },
  })
  const soDoSetor = emprestados.filter(n => !n.emprestado_colaborador_id).map(n => n.id)
  const comColaborador = emprestados.filter(n => n.emprestado_colaborador_id).map(n => n.id)
  if (soDoSetor.length > 0) {
    await tx.notebooks.updateMany({
      where: { id: { in: soDoSetor } },
      data: { emprestado: false, emprestado_colaborador_id: null, emprestado_desde: null, emprestado_setor_id: null, emprestado_obs: null },
    })
  }
  if (comColaborador.length > 0) {
    await tx.notebooks.updateMany({ where: { id: { in: comColaborador } }, data: { emprestado_setor_id: null } })
  }
  resultado.emprestimos_encerrados = soDoSetor
  resultado.emprestimos_detalhes = emprestados
    .filter(n => !n.emprestado_colaborador_id)
    .map(n => ({ notebook_id: n.id, emprestado_desde: n.emprestado_desde ? n.emprestado_desde.toISOString() : null, emprestado_obs: n.emprestado_obs }))
  resultado.emprestimos_sem_setor = comColaborador
  resultado.total += emprestados.length

  const monitores = await tx.alocacoes_monitores.findMany({ where: { setor_id: setorId, ativo: true }, select: { id: true } })
  if (monitores.length > 0) {
    const hoje = new Date()
    await tx.alocacoes_monitores.updateMany({
      where: { id: { in: monitores.map(m => m.id) } },
      data: { ativo: false, data_fim: hoje, atualizado_em: hoje },
    })
    resultado.alocacoes_monitores_encerradas = monitores.map(m => m.id)
    resultado.total += monitores.length
  }

  return resultado
}

/** Frase curta do lote: "9 colaboradores, 11 máquinas e 2 impressoras". */
export function resumoDoLote(lote: DesvinculoEmLote): string {
  const nomes: Record<TabelaDoSetor, [string, string]> = {
    colaboradores: ['colaborador', 'colaboradores'],
    maquinas: ['máquina', 'máquinas'],
    notebooks: ['notebook', 'notebooks'],
    aparelhos: ['aparelho', 'aparelhos'],
    impressoras: ['impressora', 'impressoras'],
    ramais: ['ramal', 'ramais'],
    racks: ['rack', 'racks'],
  }
  const partes = TABELAS_DO_SETOR
    .filter(nome => lote.itens[nome]?.length)
    .map(nome => {
      const n = lote.itens[nome]!.length
      return `${n} ${nomes[nome][n === 1 ? 0 : 1]}`
    })
  const emprestimos = lote.emprestimos_encerrados.length + lote.emprestimos_sem_setor.length
  if (emprestimos) partes.push(`${emprestimos} ${emprestimos === 1 ? 'empréstimo' : 'empréstimos'}`)
  const monitores = lote.alocacoes_monitores_encerradas.length
  if (monitores) partes.push(`${monitores} ${monitores === 1 ? 'monitor' : 'monitores'}`)
  if (partes.length === 0) return 'nenhum item vinculado'
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`
}

/**
 * Restauração de um setor da lixeira: religa o que a exclusão tirou dele, mas só
 * o que continua sem setor. Item que ganhou outro setor nesse meio-tempo fica
 * onde está. Empréstimo volta se o notebook estiver livre; alocação de monitor
 * volta se o monitor não estiver alocado em outro lugar.
 */
export async function religarSetor(tx: Tx, setorId: string, lote: DesvinculoEmLote) {
  const ignorados: string[] = []
  let itens = 0
  for (const nome of TABELAS_DO_SETOR) {
    const ids = lote.itens[nome] ?? []
    if (ids.length === 0) continue
    const { count } = await delegate(tx, nome).updateMany({ where: { id: { in: ids }, setor_id: null }, data: { setor_id: setorId } })
    itens += count
    if (count < ids.length) ignorados.push(`${nome}: ${ids.length - count} já tinha(m) outro setor e ficou(aram) onde estava(m)`)
  }

  let emprestimos = 0
  for (const detalhe of lote.emprestimos_detalhes ?? []) {
    const { count } = await tx.notebooks.updateMany({
      where: { id: detalhe.notebook_id, emprestado: false, emprestado_setor_id: null },
      data: {
        emprestado: true,
        emprestado_setor_id: setorId,
        emprestado_desde: detalhe.emprestado_desde ? new Date(detalhe.emprestado_desde) : null,
        emprestado_obs: detalhe.emprestado_obs,
      },
    })
    if (count) emprestimos += 1
    else ignorados.push('notebooks: um notebook já foi emprestado de novo; o empréstimo ao setor não voltou')
  }
  for (const notebookId of lote.emprestimos_sem_setor) {
    await tx.notebooks.updateMany({ where: { id: notebookId, emprestado: true, emprestado_setor_id: null }, data: { emprestado_setor_id: setorId } })
  }

  let alocacoes = 0
  for (const alocacaoId of lote.alocacoes_monitores_encerradas) {
    const alocacao = await tx.alocacoes_monitores.findUnique({ where: { id: alocacaoId }, select: { monitor_id: true, ativo: true } })
    if (!alocacao || alocacao.ativo) continue
    const ocupado = await tx.alocacoes_monitores.count({ where: { monitor_id: alocacao.monitor_id, ativo: true } })
    if (ocupado) {
      ignorados.push('alocacoes_monitores: um monitor já foi alocado em outro lugar; a alocação no setor não voltou')
      continue
    }
    await tx.alocacoes_monitores.update({ where: { id: alocacaoId }, data: { ativo: true, data_fim: null, atualizado_em: new Date() } })
    alocacoes += 1
  }

  return { itens, emprestimos, alocacoes, ignorados }
}
