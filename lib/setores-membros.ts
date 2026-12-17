import type { Prisma } from '@prisma/client'
import { prisma, prismaComExcluidos } from '@/lib/prisma'
import { validarColaboradorSemOutraMaquinaAtiva } from '@/lib/solicitacoes-inventario'

type Tx = Prisma.TransactionClient

/** O que dá para pôr dentro de um setor: colaboradores e os itens de inventário que têm `setor_id`. */
export const TIPOS_MEMBRO = ['colaboradores', 'maquinas', 'notebooks', 'aparelhos', 'impressoras', 'ramais', 'racks'] as const
export type TipoMembro = (typeof TIPOS_MEMBRO)[number]
export type SelecaoMembros = Partial<Record<TipoMembro, string[]>>

export const ROTULO_TIPO: Record<TipoMembro, string> = {
  colaboradores: 'Colaboradores',
  maquinas: 'Máquinas',
  notebooks: 'Notebooks',
  aparelhos: 'Aparelhos',
  impressoras: 'Impressoras',
  ramais: 'Ramais',
  racks: 'Racks',
}

/** Campos que identificam cada tipo para a pessoa (o primeiro preenchido vira o nome). */
export const CAMPOS_ROTULO: Record<TipoMembro, string[]> = {
  colaboradores: ['nome'],
  maquinas: ['endereco_ip', 'nome_host', 'identificador', 'modelo'],
  notebooks: ['numero_patrimonio', 'modelo'],
  aparelhos: ['modelo', 'endereco_ip'],
  impressoras: ['endereco_ip', 'nome_host', 'modelo'],
  ramais: ['numero_ramal'],
  racks: ['nome_switch', 'numero_patrimonio'],
}

/** Vínculos que fazem as coisas andarem juntas: a alocação ativa liga colaborador e item. */
const ALOCACOES = [
  { tabela: 'alocacoes_maquinas', chave: 'maquina_id', tipo: 'maquinas' },
  { tabela: 'alocacoes_notebooks', chave: 'notebook_id', tipo: 'notebooks' },
  { tabela: 'alocacoes_aparelhos', chave: 'aparelho_id', tipo: 'aparelhos' },
  { tabela: 'alocacoes_ramais', chave: 'ramal_id', tipo: 'ramais' },
] as const

const LIMITE_MEMBROS = 500

/** Item a ligar a um colaborador no mesmo passo. Só acrescenta a alocação: não tira os outros colaboradores do item nem muda o setor dele. */
export interface NovaAlocacao { colaborador_id: string; tipo: Exclude<TipoMembro, 'colaboradores' | 'impressoras' | 'racks'>; item_id: string }

export function validarNovas(valor: unknown): NovaAlocacao[] {
  if (!Array.isArray(valor)) return []
  const tiposOk = ALOCACOES.map(a => a.tipo) as string[]
  const uuid = /^[0-9a-f-]{36}$/i
  return valor.filter((n): n is NovaAlocacao => !!n && typeof n === 'object'
    && uuid.test(String((n as NovaAlocacao).colaborador_id)) && uuid.test(String((n as NovaAlocacao).item_id))
    && tiposOk.includes(String((n as NovaAlocacao).tipo)))
}

/** Uma alocação ativa que acaba quando só um dos lados muda de setor. */
export interface Liberacao {
  tabela: (typeof ALOCACOES)[number]['tabela']
  id: string
  tipo: TipoMembro
  item_id: string
  item_rotulo: string
  colaborador_id: string
  colaborador_nome: string
}

export interface MembroPlanejado {
  tipo: TipoMembro
  id: string
  rotulo: string
  setor_id: string | null
  setor_nome: string | null
  /** `selecionado` = a pessoa escolheu; `vinculado` = veio junto por estar alocado a um item escolhido. */
  motivo: 'selecionado' | 'vinculado'
}

type Delegate = {
  findMany(args: unknown): Promise<Array<Record<string, unknown>>>
  updateMany(args: unknown): Promise<{ count: number }>
}
const delegar = (db: unknown, nome: string) => (db as Record<string, Delegate>)[nome]

export function validarSelecao(valor: unknown): SelecaoMembros {
  const saida: SelecaoMembros = {}
  if (!valor || typeof valor !== 'object') return saida
  for (const tipo of TIPOS_MEMBRO) {
    const lista = (valor as Record<string, unknown>)[tipo]
    if (Array.isArray(lista)) {
      const ids = [...new Set(lista.filter((id): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)))]
      if (ids.length) saida[tipo] = ids
    }
  }
  return saida
}

export function selecaoVazia(selecao: SelecaoMembros) {
  return TIPOS_MEMBRO.every(tipo => !selecao[tipo]?.length)
}

/**
 * Monta a lista final do que vai para o setor: o que foi escolhido e, a menos que `levarVinculados` seja false, tudo o que
 * está ligado por alocação ativa (colaborador ↔ máquina/notebook/aparelho/ramal), seguindo a cadeia até acabar. Não grava nada.
 */
export async function planejarMovimento(selecao: SelecaoMembros, opcoes: { levarVinculados?: boolean } = {}): Promise<MembroPlanejado[]> {
  const levarVinculados = opcoes.levarVinculados !== false
  const escolhidos = new Map<string, 'selecionado' | 'vinculado'>()
  const chave = (tipo: TipoMembro, id: string) => `${tipo}:${id}`
  const fila: Array<[TipoMembro, string]> = []
  for (const tipo of TIPOS_MEMBRO) {
    for (const id of selecao[tipo] ?? []) {
      escolhidos.set(chave(tipo, id), 'selecionado')
      fila.push([tipo, id])
    }
  }
  const adicionar = (tipo: TipoMembro, id: string | null | undefined) => {
    if (!id || escolhidos.has(chave(tipo, id))) return
    escolhidos.set(chave(tipo, id), 'vinculado')
    fila.push([tipo, id])
  }

  while (levarVinculados && fila.length) {
    if (escolhidos.size > LIMITE_MEMBROS) throw new Error(`Seleção grande demais (mais de ${LIMITE_MEMBROS} registros ligados).`)
    const [tipo, id] = fila.shift()!
    if (tipo === 'colaboradores') {
      for (const a of ALOCACOES) {
        const linhas = await delegar(prisma, a.tabela).findMany({ where: { colaborador_id: id, ativo: true }, select: { [a.chave]: true } })
        for (const linha of linhas) adicionar(a.tipo, linha[a.chave] as string | null)
      }
    } else {
      const a = ALOCACOES.find(x => x.tipo === tipo)
      if (!a) continue
      const linhas = await delegar(prisma, a.tabela).findMany({ where: { [a.chave]: id, ativo: true }, select: { colaborador_id: true } })
      for (const linha of linhas) adicionar('colaboradores', linha.colaborador_id as string | null)
    }
  }

  const setores = new Map((await prisma.setores.findMany({ select: { id: true, nome: true } })).map(s => [s.id, s.nome]))
  const resultado: MembroPlanejado[] = []
  for (const tipo of TIPOS_MEMBRO) {
    const ids = [...escolhidos.keys()].filter(k => k.startsWith(`${tipo}:`)).map(k => k.slice(tipo.length + 1))
    if (!ids.length) continue
    const campos = CAMPOS_ROTULO[tipo]
    const linhas = await delegar(prisma, tipo).findMany({
      where: { id: { in: ids } },
      select: { id: true, setor_id: true, ...Object.fromEntries(campos.map(c => [c, true])) },
    })
    for (const linha of linhas) {
      const rotulo = campos.map(c => linha[c]).find(v => typeof v === 'string' && v.trim()) as string | undefined
      const setorId = (linha.setor_id as string | null) ?? null
      resultado.push({
        tipo,
        id: linha.id as string,
        rotulo: rotulo?.trim() || 'Sem identificação',
        setor_id: setorId,
        setor_nome: setorId ? (setores.get(setorId) ?? null) : null,
        motivo: escolhidos.get(chave(tipo, linha.id as string)) ?? 'vinculado',
      })
    }
  }
  return resultado
}

/**
 * Alocações ativas que ficariam com um lado fora do setor: o colaborador muda e o item fica (ou o contrário). Elas são
 * encerradas (o item fica sem esse colaborador alocado). Vincular um item novo a um colaborador nunca encerra alocações.
 */
export async function planejarLiberacoes(plano: MembroPlanejado[], destinoId?: string | null): Promise<Liberacao[]> {
  const movendo = (m: MembroPlanejado) => m.setor_id !== (destinoId ?? null) || !destinoId
  const noPlano = new Set(plano.map(m => `${m.tipo}:${m.id}`))
  const rotulos = new Map(plano.map(m => [`${m.tipo}:${m.id}`, m.rotulo]))
  const colabsMovendo = new Set(plano.filter(m => m.tipo === 'colaboradores' && movendo(m)).map(m => m.id))
  const itensMovendo = new Set(plano.filter(m => m.tipo !== 'colaboradores' && movendo(m)).map(m => `${m.tipo}:${m.id}`))
  const saida: Liberacao[] = []
  const vistos = new Set<string>()

  for (const a of ALOCACOES) {
    const linhas = await delegar(prisma, a.tabela).findMany({
      where: { ativo: true, OR: [{ colaborador_id: { in: [...colabsMovendo] } }, { [a.chave]: { in: plano.filter(m => m.tipo === a.tipo).map(m => m.id) } }] },
      select: { id: true, colaborador_id: true, [a.chave]: true, colaborador: { select: { nome: true } }, [a.tipo === 'ramais' ? 'ramal' : a.chave.replace('_id', '')]: { select: { [CAMPOS_ROTULO[a.tipo][0]]: true } } },
    })
    for (const l of linhas) {
      const colabId = l.colaborador_id as string
      const itemId = l[a.chave] as string
      const itemChave = `${a.tipo}:${itemId}`
      const colabSai = colabsMovendo.has(colabId)
      const itemSai = itensMovendo.has(itemChave)
      const colabDentro = noPlano.has(`colaboradores:${colabId}`)
      const itemDentro = noPlano.has(itemChave)
      // Um lado muda e o outro não vai junto, ou o item passa para outro colaborador.
      const separado = (colabSai && !itemDentro) || (itemSai && !colabDentro)
      if (!separado || vistos.has(`${a.tabela}:${l.id}`)) continue
      vistos.add(`${a.tabela}:${l.id}`)
      const relacao = l[a.chave.replace('_id', '')] as Record<string, unknown> | null | undefined
      saida.push({
        tabela: a.tabela, id: l.id as string, tipo: a.tipo, item_id: itemId, colaborador_id: colabId,
        colaborador_nome: ((l.colaborador as { nome?: string } | null)?.nome) ?? 'Colaborador',
        item_rotulo: rotulos.get(itemChave) ?? (relacao ? String(Object.values(relacao).find(v => typeof v === 'string' && v) ?? 'Item') : 'Item'),
      })
    }
  }
  return saida
}

export interface ResultadoMovimento {
  /** Quem de fato mudou de setor (quem já estava no destino fica de fora). */
  movidos: MembroPlanejado[]
  liberadas: Liberacao[]
  novas: Array<{ colaborador_nome: string; item_rotulo: string; tipo: TipoMembro }>
  ja_no_setor: number
}

/** Põe o plano dentro do setor (troca o `setor_id`; itens de outro setor simplesmente mudam). Roda na transação de quem chama. */
export async function aplicarMovimento(
  tx: Tx, setorId: string, plano: MembroPlanejado[], liberacoes: Liberacao[] = [], novas: NovaAlocacao[] = [],
): Promise<ResultadoMovimento> {
  const movidos = plano.filter(m => m.setor_id !== setorId)
  for (const tipo of TIPOS_MEMBRO) {
    const ids = movidos.filter(m => m.tipo === tipo).map(m => m.id)
    if (ids.length) await delegar(tx, tipo).updateMany({ where: { id: { in: ids } }, data: { setor_id: setorId } })
  }
  const agora = new Date()
  for (const a of ALOCACOES) {
    const ids = liberacoes.filter(l => l.tabela === a.tabela).map(l => l.id)
    if (ids.length) await delegar(tx, a.tabela).updateMany({ where: { id: { in: ids } }, data: { ativo: false, data_fim: agora } })
  }
  const criadas: ResultadoMovimento['novas'] = []
  for (const n of novas) {
    const a = ALOCACOES.find(x => x.tipo === n.tipo)!
    if (n.tipo === 'maquinas') await validarColaboradorSemOutraMaquinaAtiva({ colaboradorId: n.colaborador_id, maquinaId: n.item_id, client: tx })
    await (tx as unknown as Record<string, { create(args: unknown): Promise<unknown> }>)[a.tabela].create({
      data: { colaborador_id: n.colaborador_id, [a.chave]: n.item_id, data_inicio: agora, ativo: true },
    })
    const campos = CAMPOS_ROTULO[n.tipo]
    const item = (await delegar(tx, n.tipo).findMany({ where: { id: n.item_id }, select: Object.fromEntries(campos.map(c => [c, true])) }))[0]
    criadas.push({
      colaborador_nome: plano.find(m => m.tipo === 'colaboradores' && m.id === n.colaborador_id)?.rotulo ?? 'Colaborador',
      item_rotulo: (item && (campos.map(c => item[c]).find(v => typeof v === 'string' && v.trim()) as string | undefined)) || 'Item',
      tipo: n.tipo,
    })
  }
  return { movidos, liberadas: liberacoes, novas: criadas, ja_no_setor: plano.length - movidos.length }
}

const contar = (lista: MembroPlanejado[]) =>
  TIPOS_MEMBRO.map(t => [t, lista.filter(m => m.tipo === t).length] as const).filter(([, n]) => n > 0)
    .map(([t, n]) => `${n} ${ROTULO_TIPO[t].toLowerCase()}`).join(', ')

/** Um único "Processo em lote" para tudo o que entrou no setor, com de onde cada um veio. */
export function registroDoMovimento(
  setor: { id: string; nome: string },
  r: ResultadoMovimento,
  usuario: { usuario_id: string | null; usuario_nome: string | null },
): Prisma.audit_logUncheckedCreateInput {
  const vinculados = r.movidos.filter(m => m.motivo === 'vinculado').length
  return {
    tabela: 'setores',
    registro_id: setor.id,
    acao: 'LOTE',
    descricao: `Setor "${setor.nome}": ${r.movidos.length} registro(s) movido(s) para o setor (${contar(r.movidos)})${vinculados ? `, ${vinculados} junto(s) por estarem vinculados` : ''}${r.liberadas.length ? `; ${r.liberadas.length} alocação(ões) encerrada(s) por mudança de setor` : ''}${r.novas.length ? `; ${r.novas.length} nova(s) alocação(ões)` : ''}`,
    dados_anteriores: {
      setor_anterior: r.movidos.map(m => ({ tipo: m.tipo, id: m.id, rotulo: m.rotulo, setor_id: m.setor_id, setor_nome: m.setor_nome })),
    } as Prisma.InputJsonValue,
    dados_novos: {
      operacao: 'Itens movidos para o setor',
      movidos: r.movidos.map(m => ({ tipo: m.tipo, id: m.id, rotulo: m.rotulo, motivo: m.motivo })),
      total: r.movidos.length,
      alocacoes_encerradas: r.liberadas.map(l => ({ tabela: l.tabela, id: l.id, colaborador: l.colaborador_nome, item: l.item_rotulo })),
      alocacoes_criadas: r.novas.map(n => ({ colaborador: n.colaborador_nome, item: n.item_rotulo, tipo: n.tipo })),
      ja_estavam_no_setor: r.ja_no_setor,
    } as Prisma.InputJsonValue,
    usuario_id: usuario.usuario_id,
    usuario_nome: usuario.usuario_nome,
  }
}

export { prismaComExcluidos }
