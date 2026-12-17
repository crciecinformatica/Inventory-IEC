import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { prismaComExcluidos } from '@/lib/prisma'
import { getAuditSession, registrarAuditoria, TABELA_LABELS } from '@/lib/audit'
import { ehTabelaComExclusao, restaurarRegistro, type TabelaComExclusao } from '@/lib/exclusao-logica'

export const runtime = 'nodejs'

// Lixeira do inventário (somente admin/dev): lista o que foi excluído e restaura.
// Usa prismaComExcluidos, o único cliente que enxerga linhas com excluido_em.

type Linha = { id: string; excluido_em: Date | null; excluido_por: string | null; excluido_snapshot?: unknown; [k: string]: unknown }

const ROTULO: Record<TabelaComExclusao, (r: Linha) => string> = {
  colaboradores: r => [r.nome, r.codigo].filter(Boolean).join(' · ') || r.id,
  maquinas: r => String(r.nome_host ?? r.ip ?? r.id),
  notebooks: r => [r.modelo, r.patrimonio].filter(Boolean).join(' · ') || r.id,
  aparelhos: r => [r.modelo, r.imei].filter(Boolean).join(' · ') || r.id,
  ramais: r => String(r.numero_ramal ?? r.id),
  impressoras: r => String(r.nome_host ?? r.ip ?? r.id),
  racks: r => String(r.nome_switch ?? r.id),
  setores: r => String((r.excluido_snapshot as { nome_original?: string } | null)?.nome_original ?? r.nome ?? r.id),
  monitores: r => {
    // Os códigos do monitor são liberados na exclusão e ficam no snapshot.
    const codigos = (r.excluido_snapshot as { codigos?: { codigo_interno?: string | null; patrimonio?: string | null } } | null)?.codigos
    const codigo = r.codigo_interno ?? r.patrimonio ?? codigos?.patrimonio ?? codigos?.codigo_interno
    return [codigo, r.marca, r.modelo].filter(Boolean).join(' · ') || r.id
  },
}

function semSnapshot(linha: Linha): Record<string, unknown> {
  const { excluido_snapshot, ...resto } = linha
  const justificativa = (excluido_snapshot as { justificativa?: string | null } | null)?.justificativa ?? null
  return JSON.parse(JSON.stringify({ ...resto, ...(justificativa ? { justificativa_exclusao: justificativa } : {}) }))
}

function cliente(tabela: TabelaComExclusao) {
  return prismaComExcluidos[tabela] as unknown as {
    findMany(args: unknown): Promise<Linha[]>
    findUnique(args: unknown): Promise<Linha | null>
  }
}

export async function GET(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied

  const filtro = new URL(request.url).searchParams.get('tabela')
  const tabelas = (ehTabelaComExclusao(filtro) ? [filtro] : Object.keys(ROTULO)) as TabelaComExclusao[]

  const grupos = await Promise.all(tabelas.map(async tabela => {
    const linhas = await cliente(tabela).findMany({
      where: { excluido_em: { not: null } },
      orderBy: { excluido_em: 'desc' },
      take: 200,
    })
    return linhas.map(linha => ({
      tabela,
      tabela_label: TABELA_LABELS[tabela] ?? tabela,
      id: linha.id,
      rotulo: ROTULO[tabela](linha),
      excluido_em: linha.excluido_em,
      excluido_por: linha.excluido_por,
      justificativa: (linha.excluido_snapshot as { justificativa?: string | null } | null)?.justificativa ?? null,
    }))
  }))

  const data = grupos.flat().sort((a, b) => new Date(b.excluido_em ?? 0).getTime() - new Date(a.excluido_em ?? 0).getTime())
  return NextResponse.json({ data, total: data.length })
}

export async function POST(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied

  const body = await request.json().catch(() => null) as { tabela?: unknown; id?: unknown } | null
  if (!body || !ehTabelaComExclusao(body.tabela) || typeof body.id !== 'string') {
    return NextResponse.json({ error: 'Informe tabela e id.' }, { status: 400 })
  }

  const tabela = body.tabela
  const anterior = await cliente(tabela).findUnique({ where: { id: body.id } })
  const resultado = await restaurarRegistro(tabela, body.id)
  if (!resultado.ok || !anterior) return NextResponse.json({ error: 'Registro não está na lixeira.' }, { status: 404 })

  const refeito = [
    resultado.alocacoesRestauradas > 0 && `${resultado.alocacoesRestauradas} alocação(ões) reativada(s)`,
    resultado.itensReligados !== undefined && `${resultado.itensReligados} item(ns) religado(s) ao setor`,
    resultado.emprestimosRestaurados > 0 && `${resultado.emprestimosRestaurados} empréstimo(s) refeito(s)`,
  ].filter(Boolean).join(', ')
  const naoRefeito = resultado.ignorados.length > 0 ? `; não refeito: ${resultado.ignorados.join('; ')}` : ''

  const restaurado = await cliente(tabela).findUnique({ where: { id: body.id } })
  const { usuario_id, usuario_nome } = await getAuditSession()
  await registrarAuditoria({
    tabela, registro_id: body.id, acao: 'RESTAURAR',
    descricao: `${TABELA_LABELS[tabela] ?? tabela}: "${ROTULO[tabela](anterior)}" restaurado da lixeira${refeito ? ` (${refeito})` : ''}${naoRefeito}`,
    // Antes: como estava na lixeira (com quem excluiu e a justificativa). Depois: o registro de volta.
    dados_anteriores: semSnapshot(anterior),
    dados_novos: restaurado ? semSnapshot(restaurado) : null,
    usuario_id, usuario_nome,
  })

  return NextResponse.json(resultado)
}
