import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { classificarTermo, ordenarPorRelevancia, pontuarCampos, type ValorCampo } from '@/lib/busca-relevancia'

export const runtime = 'nodejs'

/** Resultados por tipo exibidos na busca global. */
const POR_TIPO = 5
/** Candidatos lidos do banco por tipo antes de ranquear (o `contains` traz `.10`, `.100`... junto do IP exato). */
const CANDIDATOS = 300

interface SearchResult {
  id: string
  tipo: 'colaborador' | 'maquina' | 'notebook' | 'aparelho' | 'ramal' | 'impressora'
  label: string
  sub: string
  meta: string
  href: string
  score: number
}

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ results: [] }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const q = (searchParams.get('q') || '').trim()

    if (q.length < 2) return NextResponse.json({ results: [] })

    // Mesmo padrão da rota /api/ramais que funciona
    const numQ = parseInt(q, 10)
    const isValidNum = !isNaN(numQ)

    const results = await Promise.allSettled([
      // Colaboradores
      prisma.colaboradores.findMany({
        where: {
          OR: [
            { nome: { contains: q, mode: 'insensitive' } },
            ...(isValidNum ? [{ codigo: numQ }] : []),
          ],
        },
        select: {
          id: true, nome: true, status: true, codigo: true,
          setor_rel: { select: { nome: true } },
        },
        take: CANDIDATOS,
      }),

      // Máquinas
      prisma.maquinas.findMany({
        where: {
          OR: [
            { nome_host:    { contains: q, mode: 'insensitive' } },
            { identificador:{ contains: q, mode: 'insensitive' } },
            { fabricante:   { contains: q, mode: 'insensitive' } },
            { modelo:       { contains: q, mode: 'insensitive' } },
            { setor_rel: { nome: { contains: q, mode: 'insensitive' } } },
            { endereco_ip:   { contains: q, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true, nome_host: true, identificador: true,
          fabricante: true, modelo: true,
          setor_rel: { select: { nome: true } }, endereco_ip: true
        },
        take: CANDIDATOS,
      }),

      // Notebooks
      prisma.notebooks.findMany({
        where: {
          OR: [
            { modelo:           { contains: q, mode: 'insensitive' } },
            { numero_patrimonio:{ contains: q, mode: 'insensitive' } },
            { fabricante:       { contains: q, mode: 'insensitive' } },
            { setor_rel: { nome: { contains: q, mode: 'insensitive' } } },
          ],
        },
        select: {
          id: true, modelo: true, fabricante: true,
          numero_patrimonio: true,
          setor_rel: { select: { nome: true } },
        },
        take: CANDIDATOS,
      }),

      // Aparelhos
      prisma.aparelhos.findMany({
        where: {
          OR: [
            { modelo:      { contains: q, mode: 'insensitive' } },
            { endereco_ip: { contains: q, mode: 'insensitive' } },
            { endereco_mac:{ contains: q, mode: 'insensitive' } },
            { setor_rel: { nome: { contains: q, mode: 'insensitive' } } },
          ],
        },
        select: {
          id: true, modelo: true, endereco_ip: true, endereco_mac: true,
          setor_rel: { select: { nome: true } },
        },
        take: CANDIDATOS,
      }),

      // Ramais — exatamente igual ao /api/ramais que funciona
      prisma.ramais.findMany({
        where: {
          OR: [
            { numero_ramal: { contains: q, mode: 'insensitive' } },
            { setor_rel: { nome: { contains: q, mode: 'insensitive' } } },
          ],
        },
        select: {
          id: true, numero_ramal: true,
          setor_rel: { select: { nome: true } },
        },
        take: CANDIDATOS,
      }),

      // Impressoras
      prisma.impressoras.findMany({
        where: {
          OR: [
            { modelo:    { contains: q, mode: 'insensitive' } },
            { localidade:{ contains: q, mode: 'insensitive' } },
            { fabricante:{ contains: q, mode: 'insensitive' } },
            { setor_rel: { nome: { contains: q, mode: 'insensitive' } } },
            { endereco_ip:   { contains: q, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true, modelo: true, fabricante: true,
          localidade: true,
          setor_rel: { select: { nome: true } },
          endereco_ip: true,
        },
        take: CANDIDATOS,
      }),
    ])

    const [
      colaboradoresRes, maquinasRes, notebooksRes,
      aparelhosRes, ramaisRes, impressorasRes,
    ] = results

    // Log de erros parciais sem quebrar a resposta
    const names = ['colaboradores','maquinas','notebooks','aparelhos','ramais','impressoras']
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        console.error(`[search] ${names[i]} falhou:`, r.reason?.message ?? r.reason)
      }
    })

    const colaboradores = colaboradoresRes.status === 'fulfilled' ? colaboradoresRes.value : []
    const maquinas      = maquinasRes.status      === 'fulfilled' ? maquinasRes.value      : []
    const notebooks     = notebooksRes.status     === 'fulfilled' ? notebooksRes.value     : []
    const aparelhos     = aparelhosRes.status     === 'fulfilled' ? aparelhosRes.value     : []
    const ramais        = ramaisRes.status        === 'fulfilled' ? ramaisRes.value        : []
    const impressoras   = impressorasRes.status   === 'fulfilled' ? impressorasRes.value   : []

    const termo = classificarTermo(q)

    /** Ranqueia os candidatos de um tipo, guarda os POR_TIPO melhores e anota a pontuação. */
    function top<T>(itens: T[], campos: (item: T) => ValorCampo[], mapear: (item: T) => Omit<SearchResult, 'score'>) {
      return ordenarPorRelevancia(itens, q, campos)
        .slice(0, POR_TIPO)
        .map(item => ({ ...mapear(item), score: pontuarCampos(campos(item), termo) }))
    }

    const mapped: SearchResult[] = [
      ...top(colaboradores, (c: any) => [c.codigo, c.nome, c.setor_rel?.nome], (c: any) => ({
        id: c.id,
        tipo: 'colaborador',
        label: c.nome,
        sub: c.setor_rel?.nome ?? '',
        meta: c.status ?? '',
        href: `/colaboradores?inspect=${c.id}`,
      })),
      ...top(maquinas, (m: any) => [m.endereco_ip, m.nome_host, m.identificador, m.modelo, m.fabricante, m.setor_rel?.nome], (m: any) => ({
        id: m.id,
        tipo: 'maquina',
        label: m.endereco_ip || m.nome_host || m.identificador || '—',
        sub: [m.nome_host, m.fabricante, m.modelo].filter(Boolean).join(' · '),
        meta: m.setor_rel?.nome ?? '',
        href: `/maquinas?inspect=${m.id}`,
      })),
      ...top(notebooks, (n: any) => [n.numero_patrimonio, n.modelo, n.fabricante, n.setor_rel?.nome], (n: any) => ({
        id: n.id,
        tipo: 'notebook',
        label: n.numero_patrimonio || n.modelo || '—',
        sub: [n.fabricante, n.modelo].filter(Boolean).join(' '),
        meta: n.setor_rel?.nome ?? '',
        href: `/notebooks?inspect=${n.id}`,
      })),
      ...top(aparelhos, (a: any) => [a.endereco_ip, a.endereco_mac, a.modelo, a.setor_rel?.nome], (a: any) => ({
        id: a.id,
        tipo: 'aparelho',
        label: a.modelo || '—',
        sub: a.endereco_ip || '',
        meta: a.setor_rel?.nome ?? '',
        href: `/aparelhos?inspect=${a.id}`,
      })),
      ...top(ramais, (r: any) => [r.numero_ramal, r.setor_rel?.nome], (r: any) => ({
        id: r.id,
        tipo: 'ramal',
        label: r.numero_ramal != null ? `Ramal ${r.numero_ramal}` : '—',
        sub: r.setor_rel?.nome ?? '',
        meta: '',
        href: `/ramais?inspect=${r.id}`,
      })),
      ...top(impressoras, (i: any) => [i.endereco_ip, i.modelo, i.fabricante, i.localidade, i.setor_rel?.nome], (i: any) => ({
        id: i.id,
        tipo: 'impressora',
        label: i.modelo || '—',
        sub: [i.fabricante, i.localidade].filter(Boolean).join(' · '),
        meta: i.setor_rel?.nome ?? '',
        href: `/impressoras?inspect=${i.id}`,
      })),
    ]

    // Ordem global por relevância (estável): o dropdown agrupa por tipo na
    // ordem em que cada tipo aparece, então o tipo com o match exato vem primeiro.
    mapped.sort((x, y) => y.score - x.score)

    return NextResponse.json({ results: mapped })
  } catch (error) {
    console.error('[GET /api/search]', error instanceof Error ? error.message : error)
    return NextResponse.json({ results: [] }, { status: 500 })
  }
}
