import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions, requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { enriquecerAuditoria } from '@/lib/audit-rotulos'
import { Prisma } from '@prisma/client'

/** Tabelas que entram na auditoria de um setor. */
const TABELAS_FEED_SETOR = [
  'setores',
  'colaboradores', 'maquinas', 'notebooks', 'aparelhos', 'impressoras', 'ramais', 'racks', 'monitores',
  'alocacoes_maquinas', 'alocacoes_notebooks', 'alocacoes_aparelhos', 'alocacoes_ramais', 'alocacoes_monitores',
] as const

export const runtime = 'nodejs'
type Props = { params: Promise<{ id: string }> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LIMITE = 300

export type MovimentoSetor = 'setor' | 'entrou' | 'saiu' | 'alterado'

function setorDe(dados: unknown): string | null {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return null
  const valor = (dados as Record<string, unknown>).setor_id
  return typeof valor === 'string' ? valor.toLowerCase() : null
}

/**
 * Tudo o que passou pelo setor: o próprio setor (criação/edição/exclusão) e
 * qualquer registro cujos dados citam o setor (colaborador ou ativo que entrou
 * ou saiu, criado ou excluído nele, alocações feitas ali).
 */
export async function GET(_request: Request, { params }: Props) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const denied = await requireAdmin()
  if (denied) return denied

  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Setor inválido' }, { status: 400 })
  const setorId = id.toLowerCase()

  // Só inventário. Ficam de fora pedidos (a alteração aplicada já tem o próprio
  // registro), checklists, fórum e usuários, que só citam o setor de passagem.
  const linhas = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id
      FROM audit_log
     WHERE tabela IN (${Prisma.join([...TABELAS_FEED_SETOR])})
       AND (
         (tabela = 'setores' AND registro_id = ${setorId})
         OR strpos(lower(COALESCE(dados_anteriores::text, '')), ${setorId}) > 0
         OR strpos(lower(COALESCE(dados_novos::text, '')), ${setorId}) > 0
       )
     ORDER BY created_at DESC
     LIMIT ${LIMITE}
  `
  const ids = linhas.map(linha => linha.id)
  if (ids.length === 0) return NextResponse.json({ data: [], total: 0 })

  const logs = await prisma.audit_log.findMany({
    where: { id: { in: ids } },
    orderBy: { created_at: 'desc' },
  })

  const classificados = logs.map(log => {
    let movimento: MovimentoSetor = 'alterado'
    let outro_setor_id: string | null = null
    if (log.tabela === 'setores') {
      movimento = 'setor'
    } else {
      const antes = setorDe(log.dados_anteriores)
      const depois = setorDe(log.dados_novos)
      const estavaAqui = antes === setorId
      const ficouAqui = depois === setorId
      if (log.acao === 'CREATE' || log.acao === 'ALOCAR' || log.acao === 'RESTAURAR') {
        movimento = ficouAqui || (!log.dados_novos && estavaAqui) ? 'entrou' : 'alterado'
      } else if (log.acao === 'DELETE' || log.acao === 'DESALOCAR') {
        movimento = estavaAqui || (!log.dados_anteriores && ficouAqui) ? 'saiu' : 'alterado'
      } else if (estavaAqui && !ficouAqui && log.dados_novos) {
        movimento = 'saiu'
        outro_setor_id = depois
      } else if (!estavaAqui && ficouAqui) {
        movimento = 'entrou'
        outro_setor_id = antes
      }
    }
    return { ...log, movimento, outro_setor_id }
  })

  const enriquecidos = await enriquecerAuditoria(classificados)
  // O nome do outro setor (de onde veio / para onde foi) vem do mesmo mapa de rótulos.
  const nomesSetores = new Map(
    (await prisma.setores.findMany({
      where: { id: { in: classificados.map(log => log.outro_setor_id).filter((v): v is string => Boolean(v)) } },
      select: { id: true, nome: true },
    })).map(setor => [setor.id.toLowerCase(), setor.nome]),
  )

  return NextResponse.json({
    data: enriquecidos.map(log => ({
      ...log,
      outro_setor_nome: log.outro_setor_id ? nomesSetores.get(log.outro_setor_id) ?? null : null,
    })),
    total: enriquecidos.length,
    limite: LIMITE,
  })
}
