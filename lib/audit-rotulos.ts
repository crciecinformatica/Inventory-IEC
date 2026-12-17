import { prismaComExcluidos } from '@/lib/prisma'
import { ehTabelaComExclusao } from '@/lib/exclusao-logica'
import { rotuloCampo } from '@/lib/rotulo-campo'

// Os registros de auditoria guardam IDs internos (setor_id, colaborador_id,
// emprestado_colaborador_id, "Alocação aprovada: <uuid>" etc.). Na exibição
// trocamos cada UUID pelo nome do que ele representa: colaborador vira
// "Nome · código", setor vira o nome do setor, máquina vira o host...
// Isso corrige também os registros antigos sem reescrever o histórico.

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

const CAMPOS_ID: Record<string, string> = {
  setor_id: 'Setor',
  localidade_id: 'Localidade',
  colaborador_id: 'Colaborador',
  emprestado_colaborador_id: 'Emprestado para',
  maquina_id: 'Máquina',
  notebook_id: 'Notebook',
  aparelho_id: 'Aparelho',
  ramal_id: 'Ramal',
  monitor_id: 'Monitor',
  rack_id: 'Rack',
  usuario_id: 'Usuário',
}

type LogBase = {
  id: string
  tabela: string
  registro_id: string
  acao: string
  descricao: string | null
  dados_anteriores: unknown
  dados_novos: unknown
}

function coletarUuids(valor: unknown, destino: Set<string>, profundidade = 0) {
  if (profundidade > 4 || valor === null || valor === undefined) return
  if (typeof valor === 'string') {
    for (const match of valor.match(UUID_RE) ?? []) destino.add(match.toLowerCase())
    return
  }
  if (Array.isArray(valor)) {
    for (const item of valor) coletarUuids(item, destino, profundidade + 1)
    return
  }
  if (typeof valor === 'object') {
    for (const item of Object.values(valor as Record<string, unknown>)) coletarUuids(item, destino, profundidade + 1)
  }
}

function juntar(...partes: Array<string | number | null | undefined>) {
  return partes
    .map(parte => (parte === null || parte === undefined ? '' : String(parte).trim()))
    .filter(Boolean)
    .join(' · ')
}

function rotuloColaborador(c: { nome: string; codigo: number | null } | null | undefined) {
  if (!c) return null
  return juntar(c.nome, c.codigo)
}

/** Resolve uma lista de UUIDs para rótulos legíveis (inclui registros na lixeira). */
export async function rotulosPorId(idsBrutos: Iterable<string>) {
  const ids = Array.from(new Set(Array.from(idsBrutos, id => id.toLowerCase())))
  const rotulos = new Map<string, string>()
  if (ids.length === 0) return rotulos

  const where = { id: { in: ids } }
  const db = prismaComExcluidos
  const comColaborador = { select: { id: true, colaborador: { select: { nome: true, codigo: true } } }, where }

  const [
    colaboradores, setores, localidades, usuarios, maquinas, notebooks, aparelhos,
    ramais, impressoras, racks, monitores, aMaq, aNote, aApa, aRam,
  ] = await Promise.all([
    db.colaboradores.findMany({ where, select: { id: true, nome: true, codigo: true } }),
    db.setores.findMany({ where, select: { id: true, nome: true, excluido_snapshot: true } }),
    db.localidades.findMany({ where, select: { id: true, nome: true } }),
    db.usuarios.findMany({ where, select: { id: true, nome: true } }),
    db.maquinas.findMany({ where, select: { id: true, nome_host: true, endereco_ip: true, identificador: true } }),
    db.notebooks.findMany({ where, select: { id: true, numero_patrimonio: true, modelo: true } }),
    db.aparelhos.findMany({ where, select: { id: true, modelo: true, endereco_ip: true } }),
    db.ramais.findMany({ where, select: { id: true, numero_ramal: true } }),
    db.impressoras.findMany({ where, select: { id: true, nome_host: true, endereco_ip: true, modelo: true } }),
    db.racks.findMany({ where, select: { id: true, nome_switch: true, numero_patrimonio: true } }),
    db.monitores.findMany({ where, select: { id: true, codigo_interno: true, patrimonio: true, modelo: true } }),
    db.alocacoes_maquinas.findMany(comColaborador),
    db.alocacoes_notebooks.findMany(comColaborador),
    db.alocacoes_aparelhos.findMany(comColaborador),
    db.alocacoes_ramais.findMany(comColaborador),
  ])

  const definir = (id: string, rotulo: string | null | undefined) => {
    if (rotulo && rotulo.trim()) rotulos.set(id.toLowerCase(), rotulo.trim())
  }

  for (const c of colaboradores) definir(c.id, rotuloColaborador(c))
  // Setor na lixeira tem o nome liberado (sufixo); o original fica no snapshot.
  for (const s of setores) definir(s.id, (s.excluido_snapshot as { nome_original?: string } | null)?.nome_original ?? s.nome)
  for (const l of localidades) definir(l.id, l.nome)
  for (const u of usuarios) definir(u.id, u.nome)
  for (const m of maquinas) definir(m.id, m.nome_host || m.endereco_ip || m.identificador)
  for (const n of notebooks) definir(n.id, juntar(n.numero_patrimonio, n.modelo))
  for (const a of aparelhos) definir(a.id, juntar(a.modelo, a.endereco_ip))
  for (const r of ramais) definir(r.id, r.numero_ramal ? `Ramal ${r.numero_ramal}` : null)
  for (const i of impressoras) definir(i.id, i.nome_host || i.endereco_ip || i.modelo)
  for (const r of racks) definir(r.id, r.nome_switch || r.numero_patrimonio)
  for (const m of monitores) definir(m.id, juntar(m.codigo_interno ?? m.patrimonio, m.modelo))
  for (const a of [...aMaq, ...aNote, ...aApa, ...aRam]) {
    const colaborador = rotuloColaborador(a.colaborador)
    if (colaborador) definir(a.id, `Alocação de ${colaborador}`)
  }

  return rotulos
}

/** Texto legível da descrição: UUIDs viram nomes, chaves *_id viram rótulos e "—" some. */
export function descricaoLegivel(descricao: string | null, rotulos: Map<string, string>) {
  if (!descricao) return descricao
  return descricao
    .replace(/\b([a-z_]+_id):/g, (trecho, campo: string) => (CAMPOS_ID[campo] ? `${CAMPOS_ID[campo]}:` : trecho))
    // Demais colunas no formato "campo: antes → depois" (ex.: nome_host -> Hostname).
    .replace(/(^|;\s*|,\s*)([a-z]+(?:_[a-z]+)*):(?=\s*("|vazio|—|\d|true|false|null))/g, (_t, antes: string, campo: string) => `${antes}${rotuloCampo(campo)}:`)
    .replace(UUID_RE, id => rotulos.get(id.toLowerCase()) ?? id)
    .replace(/"—"/g, 'vazio')
    .replace(/\s+—\s+Justificativa:/g, '. Justificativa:')
    .replace(/\s+—\s+/g, ' - ')
}

/**
 * Enriquece registros de auditoria para exibição: descrição legível, rótulo do
 * registro auditado, mapa id -> rótulo para os dados e, em restaurações antigas
 * sem dados, o estado atual do registro restaurado.
 */
export async function enriquecerAuditoria<T extends LogBase>(logs: T[]) {
  const ids = new Set<string>()
  for (const log of logs) {
    coletarUuids(log.descricao, ids)
    coletarUuids(log.registro_id, ids)
    coletarUuids(log.dados_anteriores, ids)
    coletarUuids(log.dados_novos, ids)
  }
  const rotulos = await rotulosPorId(ids)

  const restauracoesSemDados = logs.filter(log => log.acao === 'RESTAURAR' && !log.dados_novos && ehTabelaComExclusao(log.tabela))
  const atuais = new Map<string, Record<string, unknown>>()
  await Promise.all(restauracoesSemDados.map(async log => {
    const delegate = (prismaComExcluidos as unknown as Record<string, { findUnique(args: unknown): Promise<Record<string, unknown> | null> }>)[log.tabela]
    const atual = await delegate?.findUnique({ where: { id: log.registro_id } }).catch(() => null)
    if (atual) {
      const { excluido_snapshot: _snapshot, ...resto } = atual
      void _snapshot
      atuais.set(log.id, resto)
    }
  }))

  return logs.map(log => {
    const referencias: Record<string, string> = {}
    const usados = new Set<string>()
    coletarUuids(log.dados_anteriores, usados)
    coletarUuids(log.dados_novos, usados)
    coletarUuids(log.registro_id, usados)
    for (const id of usados) {
      const rotulo = rotulos.get(id)
      if (rotulo) referencias[id] = rotulo
    }
    return {
      ...log,
      descricao: descricaoLegivel(log.descricao, rotulos),
      registro_rotulo: rotulos.get(log.registro_id.toLowerCase()) ?? null,
      referencias,
      registro_atual: atuais.get(log.id) ?? null,
    }
  })
}
