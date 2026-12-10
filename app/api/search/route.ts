import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseQuery, rankResults, scoreItem, type Ranked, type SearchField } from '@/lib/search-ranking'
import { matchesSearch, parseSearchTokens } from '@/lib/text-search'

export const runtime = 'nodejs'

// Lê os campos pesquisáveis de cada tipo (tabelas pequenas) e decide tudo aqui:
//  - lib/search-ranking.ts pontua campo a campo (IP por octeto, modelo só palavra inteira...);
//  - lib/text-search.ts é a rede de segurança: casa sem acento/pontuação ("joao", "comunicacao")
//    e entra com nota baixa, só aparecendo quando não há acerto melhor.
const TEXT_ONLY_SCORE = 10

type TipoResult = 'colaborador' | 'maquina' | 'notebook' | 'aparelho' | 'ramal' | 'impressora'

const TYPE_ORDER: Record<TipoResult, number> = {
  maquina: 0, impressora: 1, aparelho: 2, notebook: 3, ramal: 4, colaborador: 5,
}

interface SearchResult {
  id: string
  tipo: TipoResult
  label: string
  sub: string
  meta: string
  href: string
}

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ results: [] }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const q = (searchParams.get('q') || '').trim().replace(/\s+/g, ' ')

    if (q.length < 2) return NextResponse.json({ results: [] })

    const query = parseQuery(q)
    const tokens = parseSearchTokens(q)

    const results = await Promise.allSettled([
      prisma.colaboradores.findMany({
        select: {
          id: true, nome: true, codigo: true, status: true,
          setor_rel: { select: { nome: true } },
        },
      }),
      prisma.maquinas.findMany({
        select: {
          id: true, nome_host: true, identificador: true,
          fabricante: true, modelo: true, endereco_ip: true,
          setor_rel: { select: { nome: true } },
        },
      }),
      prisma.notebooks.findMany({
        select: {
          id: true, modelo: true, fabricante: true, numero_patrimonio: true,
          setor_rel: { select: { nome: true } },
        },
      }),
      prisma.aparelhos.findMany({
        select: {
          id: true, modelo: true, endereco_ip: true, endereco_mac: true,
          setor_rel: { select: { nome: true } },
        },
      }),
      prisma.ramais.findMany({
        select: {
          id: true, numero_ramal: true,
          setor_rel: { select: { nome: true } },
        },
      }),
      prisma.impressoras.findMany({
        select: {
          id: true, modelo: true, fabricante: true, localidade: true,
          nome_host: true, endereco_ip: true,
          setor_rel: { select: { nome: true } },
        },
      }),
    ])

    // Log de erros parciais sem quebrar a resposta
    const names = ['colaboradores', 'maquinas', 'notebooks', 'aparelhos', 'ramais', 'impressoras']
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        console.error(`[search] ${names[i]} falhou:`, r.reason?.message ?? r.reason)
      }
    })

    const value = <T,>(r: PromiseSettledResult<T[]>) => (r.status === 'fulfilled' ? r.value : [])
    const [colaboradores, maquinas, notebooks, aparelhos, ramais, impressoras] = [
      value(results[0]), value(results[1]), value(results[2]),
      value(results[3]), value(results[4]), value(results[5]),
    ]

    const entries: Ranked<SearchResult>[] = []
    const add = (result: SearchResult, fields: SearchField[]) => {
      let score = scoreItem(query, fields)
      if (score === 0) {
        // UUID fica fora do "contém": tem "30" em quase todos.
        const textValues = fields.filter(field => field.kind !== 'uuid').map(field => field.value)
        if (matchesSearch(textValues, tokens)) score = TEXT_ONLY_SCORE
      }
      if (score === 0) return
      entries.push({ item: result, score, typeOrder: TYPE_ORDER[result.tipo], label: result.label })
    }

    for (const c of colaboradores) {
      add({
        id: c.id,
        tipo: 'colaborador',
        label: c.nome,
        sub: c.setor_rel?.nome ?? '',
        meta: c.status ?? '',
        href: `/colaboradores?inspect=${c.id}`,
      }, [
        { kind: 'name', value: c.nome },
        { kind: 'code', value: c.codigo },
      ])
    }

    for (const m of maquinas) {
      add({
        id: m.id,
        tipo: 'maquina',
        label: m.endereco_ip || m.nome_host || m.identificador || '—',
        sub: [m.nome_host, m.fabricante, m.modelo].filter(Boolean).join(' · '),
        meta: m.setor_rel?.nome ?? '',
        href: `/maquinas?inspect=${m.id}`,
      }, [
        { kind: 'ip', value: m.endereco_ip },
        { kind: 'id', value: m.nome_host },
        { kind: 'uuid', value: m.identificador },
        { kind: 'text', value: m.fabricante },
        { kind: 'text', value: m.modelo },
        { kind: 'text', value: m.setor_rel?.nome },
      ])
    }

    for (const n of notebooks) {
      add({
        id: n.id,
        tipo: 'notebook',
        label: n.numero_patrimonio || n.modelo || '—',
        sub: [n.fabricante, n.modelo].filter(Boolean).join(' '),
        meta: n.setor_rel?.nome ?? '',
        href: `/notebooks?inspect=${n.id}`,
      }, [
        { kind: 'id', value: n.numero_patrimonio },
        { kind: 'text', value: n.fabricante },
        { kind: 'text', value: n.modelo },
        { kind: 'text', value: n.setor_rel?.nome },
      ])
    }

    for (const a of aparelhos) {
      add({
        id: a.id,
        tipo: 'aparelho',
        label: a.modelo || '—',
        sub: a.endereco_ip || '',
        meta: a.setor_rel?.nome ?? '',
        href: `/aparelhos?inspect=${a.id}`,
      }, [
        { kind: 'ip', value: a.endereco_ip },
        { kind: 'mac', value: a.endereco_mac },
        { kind: 'text', value: a.modelo },
        { kind: 'text', value: a.setor_rel?.nome },
      ])
    }

    for (const r of ramais) {
      add({
        id: r.id,
        tipo: 'ramal',
        label: r.numero_ramal != null ? `Ramal ${r.numero_ramal}` : '—',
        sub: r.setor_rel?.nome ?? '',
        meta: '',
        href: `/ramais?inspect=${r.id}`,
      }, [
        { kind: 'id', value: r.numero_ramal },
        { kind: 'text', value: r.setor_rel?.nome },
      ])
    }

    for (const i of impressoras) {
      add({
        id: i.id,
        tipo: 'impressora',
        label: i.modelo || '—',
        sub: [i.endereco_ip, i.fabricante, i.localidade].filter(Boolean).join(' · '),
        meta: i.setor_rel?.nome ?? '',
        href: `/impressoras?inspect=${i.id}`,
      }, [
        { kind: 'ip', value: i.endereco_ip },
        { kind: 'id', value: i.nome_host },
        { kind: 'text', value: i.fabricante },
        { kind: 'text', value: i.modelo },
        { kind: 'text', value: i.localidade },
        { kind: 'text', value: i.setor_rel?.nome },
      ])
    }

    return NextResponse.json({ results: rankResults(entries).map((e) => e.item) })
  } catch (error) {
    console.error('[GET /api/search]', error instanceof Error ? error.message : error)
    return NextResponse.json({ results: [] }, { status: 500 })
  }
}
