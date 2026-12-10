import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions, requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { idsMatchingSearch } from '@/lib/text-search'
import { registrarAuditoria, getAuditSession } from '@/lib/audit'
import { withLocalidadePadrao } from '@/lib/localidades'
import { paginarPorRelevancia } from '@/lib/busca-relevancia'

export const runtime = 'nodejs'

function parseSetorIds(value: string) {
  return value.split(',').map(item => item.trim()).filter(Boolean)
}

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const page    = Math.max(1, parseInt(searchParams.get('page')  || '1', 10))
    const limit   = Math.max(1, Math.min(10000, parseInt(searchParams.get('limit') || '20', 10)))
    const search  = (searchParams.get('search') || '').trim()
    const setorId = searchParams.get('setor_id') || ''
    const setorIds = parseSetorIds(setorId)
    const localidadeId = searchParams.get('localidade_id') || ''
    const localidadeIds = parseSetorIds(localidadeId)
    const sort    = searchParams.get('sort') || 'nome_switch'
    const dir     = searchParams.get('dir') === 'desc' ? 'desc' : 'asc'

    const validSortFields: Record<string, boolean> = {
      nome_switch: true, numero_patrimonio: true, created_at: true,
    }
    const safeSort = validSortFields[sort] ? sort : 'nome_switch'

    const AND: any[] = []

    // Busca sem exigir acento/pontuação, palavras em qualquer ordem (lib/text-search).
    if (search) {
      const candidates = await prisma.racks.findMany({
        select: {
          id: true, nome_switch: true, marca_switch: true, localizacao: true, numero_patrimonio: true,
          setor_rel: { select: { nome: true } },
          localidade_rel: { select: { nome: true } },
        },
      })
      AND.push({
        id: {
          in: idsMatchingSearch(candidates, r => [
            r.nome_switch, r.marca_switch, r.localizacao, r.numero_patrimonio, r.setor_rel?.nome, r.localidade_rel?.nome,
          ], search),
        },
      })
    }

    if (setorIds.length === 1) AND.push({ setor_id: setorIds[0] })
    if (setorIds.length > 1) AND.push({ setor_id: { in: setorIds } })
    if (localidadeIds.length === 1) AND.push({ localidade_id: localidadeIds[0] })
    if (localidadeIds.length > 1) AND.push({ localidade_id: { in: localidadeIds } })

    const where: any = AND.length > 0 ? { AND } : {}

    const include = {
      setor_rel: { select: { id: true, nome: true } },
      localidade_rel: { select: { id: true, nome: true } },
    }
    const orderBy = { [safeSort]: dir }

    const [data, total] = search
      ? await paginarPorRelevancia({
          termo: search,
          page,
          limit,
          buscarCandidatos: take => prisma.racks.findMany({ where, orderBy, take, include }),
          campos: item => [
            item.numero_patrimonio, item.nome_switch, item.marca_switch, item.localizacao,
            item.setor_rel?.nome, item.localidade_rel?.nome,
          ],
        })
      : await Promise.all([
          prisma.racks.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy, include }),
          prisma.racks.count({ where }),
        ])

    const mapped = data.map((r: any) => ({
      ...r,
      setor_nome: r.setor_rel?.nome ?? r.localizacao ?? null,
      localidade_nome: r.localidade_rel?.nome ?? null,
      portas_livres: r.quantidade_portas != null && r.portas_em_uso != null
        ? Math.max(0, r.quantidade_portas - r.portas_em_uso)
        : null,
    }))

    return NextResponse.json({ data: mapped, total, page, totalPages: Math.ceil(total / limit) })
  } catch (error) {
    console.error('[GET /api/racks]', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Erro interno', data: [], total: 0, page: 1, totalPages: 1 }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { usuario_id, usuario_nome } = await getAuditSession()
    const body = await request.json()

    // Nunca salvar portas_livres — é calculado
    const { portas_livres, ...data } = body

    const dataComLocalidade = await withLocalidadePadrao(data)
    const item = await prisma.racks.create({ data: dataComLocalidade })

    await registrarAuditoria({
      tabela: 'racks',
      registro_id: item.id,
      acao: 'CREATE',
      descricao: `Rack "${item.nome_switch ?? item.id}" criado`,
      dados_novos: item as any,
      usuario_id,
      usuario_nome,
    })

    return NextResponse.json({
      ...item,
      portas_livres: item.quantidade_portas != null && item.portas_em_uso != null
        ? Math.max(0, item.quantidade_portas - item.portas_em_uso)
        : null,
    }, { status: 201 })
  } catch (error) {
    console.error('[POST /api/racks]', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
