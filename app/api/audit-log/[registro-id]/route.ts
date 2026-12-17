import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { enriquecerAuditoria } from '@/lib/audit-rotulos'

export const runtime = 'nodejs'
type Props = { params: Promise<{ "registro-id": string }> }

// Mapeia tabela principal para tabelas de alocação relacionadas
const TABELAS_RELACIONADAS: Record<string, string[]> = {
  maquinas: ['maquinas', 'alocacoes_maquinas'],
  notebooks: ['notebooks', 'alocacoes_notebooks'],
  aparelhos: ['aparelhos', 'alocacoes_aparelhos'],
  ramais: ['ramais', 'alocacoes_ramais'],
  impressoras: ['impressoras'],
  racks: ['racks'],
  colaboradores: ['colaboradores', 'alocacoes_maquinas', 'alocacoes_notebooks', 'alocacoes_aparelhos', 'alocacoes_ramais'],
  solicitacoes: ['solicitacoes'],
}

async function idsRelacionados(tabela: string, registroId: string) {
  if (tabela === 'maquinas') {
    const rows = await prisma.alocacoes_maquinas.findMany({ where: { maquina_id: registroId }, select: { id: true } })
    return rows.map(row => row.id)
  }
  if (tabela === 'notebooks') {
    const rows = await prisma.alocacoes_notebooks.findMany({ where: { notebook_id: registroId }, select: { id: true } })
    return rows.map(row => row.id)
  }
  if (tabela === 'aparelhos') {
    const rows = await prisma.alocacoes_aparelhos.findMany({ where: { aparelho_id: registroId }, select: { id: true } })
    return rows.map(row => row.id)
  }
  if (tabela === 'ramais') {
    const rows = await prisma.alocacoes_ramais.findMany({ where: { ramal_id: registroId }, select: { id: true } })
    return rows.map(row => row.id)
  }
  if (tabela === 'colaboradores') {
    const [maquinas, notebooks, aparelhos, ramais] = await Promise.all([
      prisma.alocacoes_maquinas.findMany({ where: { colaborador_id: registroId }, select: { id: true } }),
      prisma.alocacoes_notebooks.findMany({ where: { colaborador_id: registroId }, select: { id: true } }),
      prisma.alocacoes_aparelhos.findMany({ where: { colaborador_id: registroId }, select: { id: true } }),
      prisma.alocacoes_ramais.findMany({ where: { colaborador_id: registroId }, select: { id: true } }),
    ])
    return [
      ...maquinas.map(row => row.id),
      ...notebooks.map(row => row.id),
      ...aparelhos.map(row => row.id),
      ...ramais.map(row => row.id),
    ].filter((id): id is string => Boolean(id))
  }
  return []
}

async function ativoIdsDoColaborador(registroId: string) {
  const [maquinas, notebooks, aparelhos, ramais] = await Promise.all([
    prisma.alocacoes_maquinas.findMany({ where: { colaborador_id: registroId }, select: { maquina_id: true } }),
    prisma.alocacoes_notebooks.findMany({ where: { colaborador_id: registroId }, select: { notebook_id: true } }),
    prisma.alocacoes_aparelhos.findMany({ where: { colaborador_id: registroId }, select: { aparelho_id: true } }),
    prisma.alocacoes_ramais.findMany({ where: { colaborador_id: registroId }, select: { ramal_id: true } }),
  ])
  return [
    ...maquinas.map(row => row.maquina_id),
    ...notebooks.map(row => row.notebook_id),
    ...aparelhos.map(row => row.aparelho_id),
    ...ramais.map(row => row.ramal_id),
  ].filter((id): id is string => Boolean(id))
}

function payloadDoLogTemColaborador(log: { dados_anteriores: unknown; dados_novos: unknown }, colaboradorId: string) {
  const hasColaborador = (value: unknown): boolean => {
    if (!value || typeof value !== 'object') return false
    if (Array.isArray(value)) return value.some(hasColaborador)
    const record = value as Record<string, unknown>
    if (record.colaborador_id === colaboradorId) return true
    return Object.values(record).some(hasColaborador)
  }
  return hasColaborador(log.dados_anteriores) || hasColaborador(log.dados_novos)
}

/** Processos em lote (ex.: setor desativado/excluído) que mexeram neste registro. */
async function logsDeLote(registroId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(registroId)) return []
  const linhas = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM audit_log
     WHERE acao = 'LOTE'
       AND strpos(lower(COALESCE(dados_anteriores::text, '')), ${registroId.toLowerCase()}) > 0
     ORDER BY created_at DESC
     LIMIT 50
  `
  if (linhas.length === 0) return []
  return prisma.audit_log.findMany({ where: { id: { in: linhas.map(linha => linha.id) } } })
}

function juntarLogs<T extends { id: string; created_at: Date | null }>(...listas: T[][]) {
  const porId = new Map<string, T>()
  for (const log of listas.flat()) porId.set(log.id, log)
  return Array.from(porId.values())
    .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
    .slice(0, 100)
}

export async function GET(request: Request, { params }: Props) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const { "registro-id": registro_id } = await params
  const { searchParams } = new URL(request.url)
  const tabela = searchParams.get('tabela') || ''

  const tabelasFiltro = tabela
    ? (TABELAS_RELACIONADAS[tabela] ?? [tabela])
    : undefined
  const registroIds = Array.from(new Set([registro_id, ...(await idsRelacionados(tabela, registro_id))]))

  const where: any = {
    registro_id: { in: registroIds },
    ...(tabelasFiltro ? { tabela: { in: tabelasFiltro } } : {}),
  }

  const logsBase = await prisma.audit_log.findMany({
    where,
    orderBy: { created_at: 'desc' },
    take: 100,
  })

  const lote = tabela === 'setores' ? [] : await logsDeLote(registro_id)
  if (tabela !== 'colaboradores') return NextResponse.json(await enriquecerAuditoria(juntarLogs(logsBase, lote)))

  const ativoIds = await ativoIdsDoColaborador(registro_id)
  const logsPorAtivo = ativoIds.length > 0
    ? await prisma.audit_log.findMany({
        where: {
          registro_id: { in: ativoIds },
          tabela: { in: ['alocacoes_maquinas', 'alocacoes_notebooks', 'alocacoes_aparelhos', 'alocacoes_ramais'] },
        },
        orderBy: { created_at: 'desc' },
        take: 100,
      })
    : []
  const logs = juntarLogs(logsBase, logsPorAtivo.filter(log => payloadDoLogTemColaborador(log, registro_id)), lote)

  return NextResponse.json(await enriquecerAuditoria(logs))
}
