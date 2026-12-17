import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions, requireAdmin } from '@/lib/auth'
import { prisma, prismaComExcluidos } from '@/lib/prisma'
import { aplicarMovimento, planejarLiberacoes, planejarMovimento, validarNovas, registroDoMovimento, selecaoVazia, validarSelecao, listaExcluir } from '@/lib/setores-membros'
import { idsMatchingSearch } from '@/lib/text-search'
import { getAuditSession } from '@/lib/audit'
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
    const { nome, descricao, membros, levar_vinculados, novas_alocacoes, excluir_vinculados } = await request.json()
    const selecao = validarSelecao(membros)
    const novas = validarNovas(novas_alocacoes)

    if (!nome?.trim()) {
      return NextResponse.json({ error: 'Nome é obrigatório' }, { status: 400 })
    }

    const existe = await prisma.setores.findUnique({ where: { nome: nome.trim() } })
    if (existe) return NextResponse.json({ error: 'Setor já cadastrado' }, { status: 409 })

    // Setor novo já pode nascer com colaboradores e itens (o que estava em outro setor muda para este, junto com o que está ligado).
    const plano = selecaoVazia(selecao) ? [] : await planejarMovimento(selecao, { levarVinculados: levar_vinculados !== false, excluir: listaExcluir(excluir_vinculados) })
    const liberacoes = plano.length ? await planejarLiberacoes(plano, null) : []
    const { item, movimento } = await prismaComExcluidos.$transaction(async tx => {
      const item = await tx.setores.create({
        data: { nome: nome.trim(), descricao: descricao || null, ativo: true },
      })
      const movimento = plano.length || novas.length ? await aplicarMovimento(tx, item.id, plano, liberacoes, novas) : null
      await tx.audit_log.create({
        data: {
          tabela: 'setores', registro_id: item.id, acao: 'CREATE',
          descricao: `Setor "${item.nome}" criado`,
          dados_novos: item as unknown as Prisma.InputJsonValue, usuario_id, usuario_nome,
        },
      })
      if (movimento && (movimento.movidos.length || movimento.novas.length || movimento.liberadas.length)) {
        await tx.audit_log.create({ data: registroDoMovimento(item, movimento, { usuario_id, usuario_nome }) })
      }
      return { item, movimento }
    })

    return NextResponse.json({ ...item, movidos: movimento?.movidos.length ?? 0 }, { status: 201 })

  } catch (err) {
    console.error('[POST /api/setores]', err)
    if (err instanceof Error && /^(Colaborador já possui|Seleção grande)/.test(err.message)) return NextResponse.json({ error: err.message }, { status: 400 })
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
