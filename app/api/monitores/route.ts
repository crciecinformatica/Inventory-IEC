import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { delegate } from '@/lib/checklists-validacao'
import { getAuditSession, registrarAuditoria } from '@/lib/audit'
import { paginarPorRelevancia } from '@/lib/busca-relevancia'
import { idsMatchingSearch } from '@/lib/text-search'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const page = Math.max(1, Number(searchParams.get('page') || 1))
  const limit = Math.max(1, Math.min(10000, Number(searchParams.get('limit') || 20)))
  const search = (searchParams.get('search') || '').trim()
  const setorIds = (searchParams.get('setor_id') || '').split(',').map(v => v.trim()).filter(Boolean)
  const localidadeIds = (searchParams.get('localidade_id') || '').split(',').map(v => v.trim()).filter(Boolean)
  const status = searchParams.get('status') || ''
  const origem = searchParams.get('origem') || ''
  const alocacao = searchParams.get('alocacao') || ''
  const sort = searchParams.get('sort') || 'criado_em'
  const dir = searchParams.get('dir') === 'asc' ? 'asc' : 'desc'
  const orderField = ['patrimonio', 'marca', 'modelo', 'status', 'criado_em', 'checklist_revisado_em'].includes(sort) ? sort : 'criado_em'
  const where: Record<string, any> = { AND: [] }
  // Filtro sem exigir acento/pontuação, palavras em qualquer ordem (lib/text-search).
  // A ordem por relevância continua com paginarPorRelevancia (lib/busca-relevancia).
  if (search) {
    type MonitorCandidate = {
      id: string
      codigo_interno: string | null
      patrimonio: string | null
      serial: string | null
      marca: string | null
      modelo: string | null
      alocacoes: Array<{ maquina: { nome_host: string | null; patrimonio_cpu: string | null; endereco_ip: string | null } | null }>
    }
    const candidates: MonitorCandidate[] = await delegate('monitores').findMany({
      select: {
        id: true, codigo_interno: true, patrimonio: true, serial: true, marca: true, modelo: true,
        alocacoes: {
          where: { ativo: true },
          select: { maquina: { select: { nome_host: true, patrimonio_cpu: true, endereco_ip: true } } },
        },
      },
    })
    where.AND.push({
      id: {
        in: idsMatchingSearch(candidates, m => [
          m.codigo_interno, m.patrimonio, m.serial, m.marca, m.modelo,
          ...m.alocacoes.flatMap(a => [a.maquina?.nome_host, a.maquina?.patrimonio_cpu, a.maquina?.endereco_ip]),
        ], search),
      },
    })
  }
  if (setorIds.length) {
    where.AND.push({
      alocacoes: {
        some: {
          ativo: true,
          OR: [
            { setor_id: { in: setorIds } },
            { maquina: { setor_id: { in: setorIds } } },
          ],
        },
      },
    })
  }
  if (localidadeIds.length) {
    where.AND.push({ alocacoes: { some: { ativo: true, maquina: { localidade_id: { in: localidadeIds } } } } })
  }
  if (status) where.AND.push({ status })
  if (origem === 'checklist') where.AND.push({ criado_via_checklist: true })
  if (origem === 'manual') where.AND.push({ criado_via_checklist: false })
  if (alocacao === 'alocado') where.AND.push({ alocacoes: { some: { ativo: true } } })
  if (alocacao === 'livre') where.AND.push({ NOT: { alocacoes: { some: { ativo: true } } } })
  if (where.AND.length === 0) delete where.AND
  const include = {
    alocacoes: {
      where: { ativo: true },
      include: {
        maquina: {
          include: {
            setor_rel: true,
            localidade_rel: true,
            alocacoes: {
              where: { ativo: true },
              include: {
                colaborador: {
                  include: {
                    setor_rel: true,
                    localidade_rel: true,
                  },
                },
              },
            },
          },
        },
        setor: true,
      },
    },
  }
  const orderBy = { [orderField]: dir }

  const [data, total]: [any[], number] = search
    ? await paginarPorRelevancia<any>({
        termo: search,
        page,
        limit,
        buscarCandidatos: take => delegate('monitores').findMany({ where, orderBy, take, include }),
        campos: monitor => {
          const maquina = monitor.alocacoes?.[0]?.maquina
          return [
            monitor.patrimonio, monitor.codigo_interno, monitor.serial,
            maquina?.endereco_ip, maquina?.nome_host, maquina?.patrimonio_cpu,
            monitor.marca, monitor.modelo,
          ]
        },
      })
    : await Promise.all([
        delegate('monitores').findMany({ where, skip: (page - 1) * limit, take: limit, orderBy, include }),
        delegate('monitores').count({ where }),
      ])
  const normalized = data.map((monitor: any) => {
    const active = monitor.alocacoes?.[0] ?? null
    const setor = active?.setor ?? active?.maquina?.setor_rel ?? null
    const localidade = active?.maquina?.localidade_rel ?? null
    const colaboradores = (active?.maquina?.alocacoes ?? [])
      .map((alocacao: any) => alocacao.colaborador)
      .filter(Boolean)
    return {
      ...monitor,
      status_text: monitor.status ?? null,
      status: null,
      alocacao_ativa: active,
      setor_id: setor?.id ?? active?.setor_id ?? active?.maquina?.setor_id ?? null,
      setor_nome: setor?.nome ?? null,
      localidade_id: localidade?.id ?? active?.maquina?.localidade_id ?? null,
      localidade_nome: localidade?.nome ?? null,
      maquina_id: active?.maquina_id ?? null,
      maquina_nome: active?.maquina?.nome_host ?? null,
      maquina_patrimonio: active?.maquina?.patrimonio_cpu ?? null,
      maquina_ip: active?.maquina?.endereco_ip ?? null,
      colaboradores,
      colaboradores_nomes: colaboradores.map((colaborador: any) => colaborador.nome).filter(Boolean),
      colaboradores_resumo: colaboradores.map((colaborador: any) => colaborador.nome).filter(Boolean).join(', '),
      data_revisao: monitor.checklist_revisado_em ?? null,
    }
  })
  return NextResponse.json({ data: normalized, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) })
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { usuario_id, usuario_nome } = await getAuditSession()
  const body = await request.json()
  const monitor = await delegate('monitores').create({
    data: {
      codigo_interno: body?.codigo_interno ?? null,
      patrimonio: body?.patrimonio ?? null,
      serial: body?.serial ?? null,
      marca: body?.marca ?? null,
      modelo: body?.modelo ?? null,
      status: body?.status ?? 'ativo',
      criado_via_checklist: Boolean(body?.criado_via_checklist),
      criado_por: usuario_id,
    },
  })
  await registrarAuditoria({
    tabela: 'monitores',
    registro_id: monitor.id,
    acao: 'CREATE',
    descricao: `Monitor "${monitor.codigo_interno ?? monitor.patrimonio ?? monitor.id}" criado`,
    dados_novos: monitor,
    usuario_id,
    usuario_nome,
  })
  return NextResponse.json(monitor, { status: 201 })
}
