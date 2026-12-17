import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions, requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { idsMatchingSearch } from '@/lib/text-search'
import { registrarAuditoria, getAuditSession } from '@/lib/audit'
import type { Prisma } from '@prisma/client'
import { ordenarPorRelevancia, paginarPorRelevancia } from '@/lib/busca-relevancia'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const search  = searchParams.get('search') || ''
    const ativo   = searchParams.get('ativo')  || ''
    const all     = searchParams.get('all')    === 'true'
    const page    = parseInt(searchParams.get('page')  || '1')
    const limit   = parseInt(searchParams.get('limit') || '50')

    const where: Prisma.setoresWhereInput = {}
    if (search.trim()) {
      const candidates = await prisma.setores.findMany({ select: { id: true, nome: true } })
      where.id = { in: idsMatchingSearch(candidates, s => [s.nome], search) }
    }
    if (ativo !== '') where.ativo = ativo === 'true'

    if (!all) {
      // Lista paginada com contagens = tela de Setores, só para administradores.
      const denied = await requireAdmin()
      if (denied) return denied
    }

    if (all) {
      const data = await prisma.setores.findMany({
        where,
        orderBy: { nome: 'asc' },
        select: {
          id: true,
          nome: true,
          ativo: true,
        },
      })
      return NextResponse.json(search ? ordenarPorRelevancia(data, search, setor => [setor.nome]) : data)
    }

    const include = {
      _count: {
        select: {
          colaboradores: true,
          maquinas: true,
          notebooks: true,
          aparelhos: true,
          impressoras: true,
          ramais: true,
          racks: true,
        },
      },
    }
    const orderBy = { nome: 'asc' as const }

    const [data, total] = search
      ? await paginarPorRelevancia({
          termo: search,
          page,
          limit,
          buscarCandidatos: take => prisma.setores.findMany({ where, orderBy, take, include }),
          campos: setor => [setor.nome],
        })
      : await Promise.all([
          prisma.setores.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy, include }),
          prisma.setores.count({ where }),
        ])

    return NextResponse.json({
      data,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    })
  } catch (err) {
    console.error('[GET /api/setores]', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    const denied = await requireAdmin()
    if (denied) return denied

    const { usuario_id, usuario_nome } = await getAuditSession()
    const { nome, descricao } = await request.json()

    if (!nome?.trim()) {
      return NextResponse.json({ error: 'Nome é obrigatório' }, { status: 400 })
    }

    const existe = await prisma.setores.findUnique({ where: { nome: nome.trim() } })
    if (existe) return NextResponse.json({ error: 'Setor já cadastrado' }, { status: 409 })

    const item = await prisma.setores.create({
      data: {
        nome: nome.trim(),
        descricao: descricao || null,
        ativo: true,
      },
    })

    await registrarAuditoria({
      tabela: 'setores', registro_id: item.id, acao: 'CREATE',
      descricao: `Setor "${item.nome}" criado`,
      dados_novos: item, usuario_id, usuario_nome,
    })

    return NextResponse.json(item, { status: 201 })
  } catch (err) {
    console.error('[POST /api/setores]', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
