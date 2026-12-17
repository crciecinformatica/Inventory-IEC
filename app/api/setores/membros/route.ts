import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions, requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { matchesSearch, parseSearchTokens } from '@/lib/text-search'
import { parseQuery, scoreItem, type SearchField, type SearchFieldKind } from '@/lib/search-ranking'
import { CAMPOS_ROTULO, TIPOS_MEMBRO, planejarLiberacoes, planejarMovimento, listaExcluir, selecaoVazia, validarSelecao, type TipoMembro } from '@/lib/setores-membros'

export const runtime = 'nodejs'

type Delegate = { findMany(args: unknown): Promise<Array<Record<string, unknown>>> }
/** Campos que a busca olha em cada tipo (os mesmos tipos de campo do painel principal). */
const COLUNAS_BUSCA: Record<TipoMembro, Array<{ coluna: string; kind: SearchFieldKind }>> = {
  colaboradores: [{ coluna: 'nome', kind: 'name' }, { coluna: 'codigo', kind: 'code' }],
  maquinas: [{ coluna: 'endereco_ip', kind: 'ip' }, { coluna: 'nome_host', kind: 'id' }, { coluna: 'identificador', kind: 'uuid' }, { coluna: 'fabricante', kind: 'text' }, { coluna: 'modelo', kind: 'text' }],
  notebooks: [{ coluna: 'numero_patrimonio', kind: 'id' }, { coluna: 'fabricante', kind: 'text' }, { coluna: 'modelo', kind: 'text' }],
  ramais: [{ coluna: 'numero_ramal', kind: 'id' }],
  racks: [{ coluna: 'nome_switch', kind: 'id' }, { coluna: 'numero_patrimonio', kind: 'id' }, { coluna: 'localizacao', kind: 'text' }],
}

const delegar = (nome: string) => (prisma as unknown as Record<string, Delegate>)[nome]

/** Busca o que dá para pôr num setor (para o formulário de setor). `tipo` + `search`; devolve até 20 com o setor atual. */
export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    const denied = await requireAdmin()
    if (denied) return denied

    const { searchParams } = new URL(request.url)
    const tipo = searchParams.get('tipo') as TipoMembro | null
    const search = (searchParams.get('search') || '').trim()
    if (!tipo || !TIPOS_MEMBRO.includes(tipo)) return NextResponse.json({ error: 'Tipo inválido' }, { status: 400 })

    const campos = CAMPOS_ROTULO[tipo]
    const colunasBusca = COLUNAS_BUSCA[tipo]
    const setores = new Map((await prisma.setores.findMany({ select: { id: true, nome: true } })).map(x => [x.id, x.nome]))
    const candidatos = await delegar(tipo).findMany({
      select: { id: true, setor_id: true, ...Object.fromEntries([...campos, ...colunasBusca.map(c => c.coluna)].map(c => [c, true])) },
      take: 3000,
    })
    const rotulo = (linha: Record<string, unknown>) =>
      (campos.map(c => linha[c]).find(v => typeof v === 'string' && v.trim()) as string | undefined)?.trim() || 'Sem identificação'
    const nomeSetor = (linha: Record<string, unknown>) => (linha.setor_id ? setores.get(linha.setor_id as string) ?? null : null)

    // Mesma busca do painel principal: pontua por tipo de campo (IP por octeto, código, MAC...) e cai em texto sem acento.
    let achados = candidatos
    if (search) {
      const consulta = parseQuery(search)
      const tokens = parseSearchTokens(search)
      const pontuados: Array<{ linha: Record<string, unknown>; nota: number }> = []
      for (const linha of candidatos) {
        const fields: SearchField[] = [
          ...colunasBusca.map(c => ({ kind: c.kind, value: linha[c.coluna] as string | number | null })),
          { kind: 'text', value: nomeSetor(linha) },
        ]
        let nota = scoreItem(consulta, fields)
        if (nota === 0 && matchesSearch(fields.filter(f => f.kind !== 'uuid').map(f => f.value), tokens)) nota = 10
        if (nota > 0) pontuados.push({ linha, nota })
      }
      achados = pontuados.sort((x, y) => y.nota - x.nota).map(x => x.linha)
    } else {
      achados = [...candidatos].sort((x, y) => rotulo(x).localeCompare(rotulo(y), 'pt-BR'))
    }
    const data = achados.slice(0, 20).map(l => ({
      id: l.id as string, rotulo: rotulo(l), setor_id: (l.setor_id as string | null) ?? null, setor_nome: nomeSetor(l),
    }))
    return NextResponse.json({ data })
  } catch (err) {
    console.error('[GET /api/setores/membros]', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}

/** Prévia: o que vai para o setor com a seleção atual, já incluindo o que está ligado por alocação ativa. Não grava nada. */
export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    const denied = await requireAdmin()
    if (denied) return denied
    const { membros, setor_id, levar_vinculados, excluir_vinculados } = await request.json()
    const selecao = validarSelecao(membros)
    if (selecaoVazia(selecao)) return NextResponse.json({ plano: [], liberacoes: [] })
    const plano = await planejarMovimento(selecao, { levarVinculados: levar_vinculados !== false, excluir: listaExcluir(excluir_vinculados) })
    const liberacoes = await planejarLiberacoes(plano, setor_id ?? null)
    // Todos os equipamentos que poderiam ir junto (sem as exclusões), para a lista de escolha.
    const equipamentos = levar_vinculados === false ? [] : (await planejarMovimento(selecao)).filter(m => m.motivo === 'vinculado')
    return NextResponse.json({
      plano: plano.map(m => ({ ...m, ja_no_setor: Boolean(setor_id) && m.setor_id === setor_id })),
      liberacoes,
      equipamentos,
    })
  } catch (err) {
    console.error('[POST /api/setores/membros]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
