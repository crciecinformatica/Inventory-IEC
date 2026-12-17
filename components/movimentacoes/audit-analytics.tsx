'use client'

import { useId, useMemo, useState, type ReactNode } from 'react'
import {
  CartesianGrid,
  Line,
  ReferenceArea,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, GitPullRequest, ListChecks, Users } from 'lucide-react'
import { DonutChart, donutSlots } from '@/components/charts/donut-chart'
import { ACAO_HEX, ACAO_LABELS, type AuditLog } from '@/lib/audit-constants'
import type { OverviewFilter } from '@/components/tables/device-overview-panel'
import { OverviewExportMenu, type OverviewExportConfig } from '@/components/tables/overview-export-menu'
import { cn } from '@/lib/utils'
import { PeriodoFiltro, type Periodo } from '@/components/movimentacoes/periodo-filtro'

const COR_ACAO = ACAO_HEX
const TICK = { fill: '#94a3b8', fontSize: 11 }

type Props = {
  items: AuditLog[]
  /** Base dos "Tipos de ação" (padrão: items). Permite combinar com o filtro de responsável. */
  itemsTipos?: AuditLog[]
  /** Base do "Quem mais registra" (padrão: items). Permite combinar com o filtro de tipo. */
  itemsResponsaveis?: AuditLog[]
  /** Total de registros (pode ser maior que os analisados). */
  total?: number
  isLoading?: boolean
  onFilter?: (filter: OverviewFilter) => void
  /** Filtros ativos (a chave `kind:value` marca o número selecionado). */
  activeKeys?: string[]
  exportConfig?: OverviewExportConfig<AuditLog>
  periodo: Periodo
  onPeriodoChange: (periodo: Periodo) => void
  /** Data do registro mais antigo (YYYY-MM-DD): o calendário não deixa ir antes disso. */
  primeiraData?: string
}

function dia(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Painel({ icon, titulo, subtitulo, children, className = '' }: { icon: ReactNode; titulo: string; subtitulo?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${className}`}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          {icon}
          <h3>{titulo}</h3>
        </div>
        {subtitulo && <span className="text-[11px] text-slate-400">{subtitulo}</span>}
      </div>
      {children}
    </section>
  )
}

function DicaSeries({ active, payload, label, series, ocultas }: { active?: boolean; payload?: Array<{ payload?: Record<string, string | number> }>; label?: string; series: Array<{ chave: string; nome: string; cor: string }>; ocultas: Set<string> }) {
  if (!active || !payload?.length) return null
  const ponto = payload[0].payload ?? {}
  const linhas = series.filter(sr => !ocultas.has(sr.chave) && Number(ponto[sr.chave]) > 0)
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800">
      <p className="mb-1 font-medium text-slate-700 dark:text-slate-100">{String(ponto.rotulo ?? label)}</p>
      {linhas.length === 0 ? (
        <p className="text-slate-400">Sem registros</p>
      ) : linhas.map(sr => (
        <p key={sr.chave} className="flex items-center justify-between gap-4 tabular-nums text-slate-500 dark:text-slate-300">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: sr.cor }} />{sr.nome}</span>
          {Number(ponto[sr.chave]).toLocaleString('pt-BR')}
        </p>
      ))}
    </div>
  )
}

/** Percentual legível: valores abaixo de 1% aparecem como "<1%" em vez de "0%". */
function pct(valor: number, total: number) {
  if (total <= 0 || valor <= 0) return '0%'
  const p = (valor / total) * 100
  return p < 1 ? '<1%' : `${Math.round(p)}%`
}

/** Rosca + legenda (até 6 fatias, o resto vira "Outros"); clicar na fatia ou na linha filtra a tabela. */
function RoscaComLegenda({
  itens,
  rotuloCentro,
  onSelect,
  selectedIds = [],
}: {
  itens: Array<{ id: string; label: string; value: number; color?: string }>
  rotuloCentro: string
  onSelect?: (id: string) => void
  selectedIds?: string[]
}) {
  const detalheId = useId()
  if (itens.length === 0) return <p className="py-8 text-center text-xs text-slate-400">Sem dados no período.</p>
  const slots = donutSlots(itens)
  const total = itens.reduce((sum, i) => sum + i.value, 0)
  const ordenados = [...itens].sort((a, b) => b.value - a.value)
  // Um único item além dos 6 aparece com o próprio nome em vez de "Outros".
  const corte = ordenados.length === 7 ? 7 : 6
  const visiveis = ordenados.slice(0, corte)
  const restantes = ordenados.slice(corte)
  const resto = restantes.reduce((sum, i) => sum + i.value, 0)
  return (
    <div className="grid items-center gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
      <DonutChart items={itens} totalLabel={rotuloCentro} onSelect={onSelect} selectedIds={selectedIds} />
      <ul className="space-y-0.5 text-xs">
        {visiveis.map(i => (
          <li key={i.id}>
            <button
              type="button"
              disabled={!onSelect}
              onClick={() => onSelect?.(i.id)}
              aria-pressed={selectedIds.includes(i.id)}
              className={`flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left transition enabled:hover:bg-slate-100 enabled:dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                selectedIds.includes(i.id)
                  ? 'bg-slate-100 dark:bg-slate-800'
                  : selectedIds.length > 0 ? 'opacity-50' : ''
              }`}
            >
              <span className="flex min-w-0 items-center gap-2 text-slate-600 dark:text-slate-300">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${slots.get(i.id)?.bg ?? ''}`} style={i.color ? { backgroundColor: i.color } : undefined} />
                <span className="truncate">{i.label}</span>
              </span>
              <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-100">{i.value}</span> · {pct(i.value, total)}
              </span>
            </button>
          </li>
        ))}
        {resto > 0 && (
          <li className="group relative">
            <div
              tabIndex={0}
              aria-describedby={detalheId}
              className="flex cursor-default items-center justify-between gap-2 rounded px-1 py-0.5 text-slate-500 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />Outros ({restantes.length})</span>
              <span className="tabular-nums"><span className="font-semibold text-slate-700 dark:text-slate-100">{resto}</span> · {pct(resto, total)}</span>
            </div>
            <div
              role="tooltip"
              id={detalheId}
              className="pointer-events-none invisible absolute bottom-full right-0 z-30 mb-1 w-60 rounded-lg border border-slate-200 bg-white p-2 text-[11px] opacity-0 shadow-xl transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 dark:border-slate-700 dark:bg-slate-800"
            >
              <ul className="space-y-0.5">
                {restantes.slice(0, 8).map(i => (
                  <li key={i.id} className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                    <span className="truncate">{i.label}</span>
                    <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-100">{i.value}</span> · {pct(i.value, total)}
                    </span>
                  </li>
                ))}
              </ul>
              {restantes.length > 8 && <p className="mt-1 text-slate-400">+ {restantes.length - 8} outros menores</p>}
            </div>
          </li>
        )}
      </ul>
    </div>
  )
}

export function AuditAnalytics({ items, itemsTipos, itemsResponsaveis, total, isLoading = false, onFilter, activeKeys = [], exportConfig, periodo, onPeriodoChange, primeiraData }: Props) {
  // O que está marcado em cada rosca (vem dos filtros ativos da página).
  const idsMarcados = (tipo: string) => activeKeys.filter(k => k.startsWith(`${tipo}:`)).map(k => k.slice(tipo.length + 1))
  const tiposMarcados = [
    ...idsMarcados('audit-action'),
    ...(activeKeys.includes('audit-edits:') ? ['UPDATE', 'EDITAR_ALOCACAO'] : []),
  ]
  const usuariosMarcados = idsMarcados('audit-user')
  const [ocultas, setOcultas] = useState<Set<string>>(new Set())
  // Arrastar no gráfico seleciona uma janela de dias; ao soltar, o período inteiro passa a ser essa janela.
  const [selecao, setSelecao] = useState<{ de: number; ate: number } | null>(null)
  // Cada rosca conta a partir do filtro da OUTRA, para os dois se cruzarem sem sumir opções.
  const rankings = useMemo(() => {
    const porAcao = new Map<string, number>()
    for (const item of itemsTipos ?? items) porAcao.set(item.acao, (porAcao.get(item.acao) ?? 0) + 1)
    const porUsuario = new Map<string, { nome: string; chave: string; valor: number }>()
    for (const item of itemsResponsaveis ?? items) {
      const quem = item.usuario_nome || 'Sem responsável'
      const chave = item.usuario_id || quem
      const atual = porUsuario.get(chave)
      if (atual) atual.valor += 1
      else porUsuario.set(chave, { nome: quem, chave, valor: 1 })
    }
    return {
      acoes: [...porAcao.entries()]
        .map(([chave, valor]) => ({ nome: ACAO_LABELS[chave] ?? chave, chave, valor, cor: COR_ACAO[chave] ?? '#94a3b8' }))
        .sort((a, b) => b.valor - a.valor),
      usuarios: [...porUsuario.values()]
        .map(u => ({ nome: u.nome, chave: u.chave, valor: u.valor, cor: '#8b5cf6' }))
        .sort((a, b) => b.valor - a.valor),
    }
  }, [items, itemsTipos, itemsResponsaveis])
  const analise = useMemo(() => {
    // Eixo do tempo = período escolhido; em "Tudo", do primeiro registro até hoje.
    const paraData = (v: string) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d) }
    const fim = periodo.ate ? paraData(periodo.ate) : new Date()
    const primeiro = items.reduce<number>((min, i) => (i.created_at ? Math.min(min, new Date(i.created_at).getTime()) : min), Infinity)
    const inicio = periodo.de ? paraData(periodo.de) : Number.isFinite(primeiro) ? new Date(primeiro) : fim
    inicio.setHours(0, 0, 0, 0)
    fim.setHours(0, 0, 0, 0)
    const porDia = new Map<string, Record<string, number>>()
    for (const d = new Date(inicio); d <= fim && porDia.size < 1500; d.setDate(d.getDate() + 1)) {
      porDia.set(dia(d), {})
    }
    const porAcao = new Map<string, number>()
    const porAcao30 = new Map<string, number>()
    const porUsuario = new Map<string, { nome: string; chave: string; valor: number }>()
    const pedidos = { abertos: 0, aprovados: 0, recusados: 0 }
    let ultimos30 = 0

    for (const item of items) {
      porAcao.set(item.acao, (porAcao.get(item.acao) ?? 0) + 1)
      const quem = item.usuario_nome || 'Sem responsável'
      const chave = item.usuario_id || quem
      const atual = porUsuario.get(chave)
      if (atual) atual.valor += 1
      else porUsuario.set(chave, { nome: quem, chave, valor: 1 })

      if (item.tabela === 'solicitacoes_inventario') {
        if (item.acao === 'CREATE') pedidos.abertos += 1
        else if (item.acao === 'APROVAR') pedidos.aprovados += 1
        else if (item.acao === 'RECUSAR' || item.acao === 'REJEITAR') pedidos.recusados += 1
      }

      if (!item.created_at) continue
      const d = new Date(item.created_at)
      const k = dia(d)
      const doDia = porDia.get(k)
      if (doDia) { doDia[item.acao] = (doDia[item.acao] ?? 0) + 1; ultimos30 += 1; porAcao30.set(item.acao, (porAcao30.get(item.acao) ?? 0) + 1) }
    }

    const acoes = [...porAcao.entries()]
      .map(([chave, valor]) => ({ nome: ACAO_LABELS[chave] ?? chave, chave, valor, cor: COR_ACAO[chave] ?? '#94a3b8' }))
      .sort((a, b) => b.valor - a.valor)
    const usuarios = [...porUsuario.values()]
      .map(u => ({ nome: u.nome, chave: u.chave, valor: u.valor, cor: '#8b5cf6' }))
      .sort((a, b) => b.valor - a.valor)
    // Uma linha por tipo de ação que aconteceu no período (as mais frequentes primeiro).
    const series = [...porAcao30.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([chave, total]) => ({ chave, nome: ACAO_LABELS[chave] ?? chave, cor: COR_ACAO[chave] ?? '#94a3b8', total }))
    const linha = [...porDia.entries()].map(([k, valores]) => {
      const [y, m, d] = k.split('-').map(Number)
      return {
        iso: k,
        dia: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
        rotulo: new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }),
        ...Object.fromEntries(series.map(sr => [sr.chave, valores[sr.chave] ?? 0])),
      } as Record<string, string | number>
    })
    const edicoes = (porAcao.get('UPDATE') ?? 0) + (porAcao.get('EDITAR_ALOCACAO') ?? 0)
    const exclusoes = porAcao.get('DELETE') ?? 0
    const ultima = items.reduce<number>((max, i) => (i.created_at ? Math.max(max, new Date(i.created_at).getTime()) : max), 0)
    return { acoes, usuarios, linha, series, pedidos, ultimos30, edicoes, exclusoes, responsaveis: porUsuario.size, ultima }
  }, [items, periodo.de, periodo.ate])

  function indiceDe(e: { activeIndex?: string | number | null } | undefined) {
    const n = Number(e?.activeIndex)
    return Number.isFinite(n) ? n : null
  }
  function concluirSelecao() {
    const sel = selecao
    setSelecao(null)
    if (!sel || sel.de === sel.ate) return
    const a = analise.linha[Math.min(sel.de, sel.ate)]?.iso
    const b = analise.linha[Math.max(sel.de, sel.ate)]?.iso
    if (typeof a === 'string' && typeof b === 'string') onPeriodoChange({ de: a, ate: b })
  }

  const cabecalho = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-2 xl:col-span-3">
        <div>
          <p className="text-xs font-semibold uppercase text-slate-400">Análise</p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Auditoria</h2>
        </div>
        {exportConfig && <OverviewExportMenu config={exportConfig} />}
      </div>
      <div className="lg:col-span-2 xl:col-span-3">
        <PeriodoFiltro periodo={periodo} onChange={onPeriodoChange} primeiraData={primeiraData} />
      </div>
    </>
  )

  if (isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3" aria-busy="true">
        {cabecalho}
        {[0, 1, 2].map(i => <div key={i} className="h-56 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60 lg:col-span-2 xl:col-span-3" />)}
      </div>
    )
  }
  if (items.length === 0) {
    return (
      <div className="grid gap-4">
        {cabecalho}
        <p className="rounded-xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">Nenhum registro neste período.</p>
      </div>
    )
  }

  const donutPedidos = [
    { id: 'abertos', label: 'Abertos', value: analise.pedidos.abertos, color: '#3b82f6' },
    { id: 'aprovados', label: 'Aprovados', value: analise.pedidos.aprovados, color: '#22c55e' },
    { id: 'recusados', label: 'Recusados', value: analise.pedidos.recusados, color: '#f87171' },
  ]
  const totalPedidos = donutPedidos.reduce((s, p) => s + p.value, 0)

  const numeros: Array<{ rotulo: string; valor: string; tom?: string; filtro?: OverviewFilter }> = [
    { rotulo: 'Registros', valor: (total || items.length).toLocaleString('pt-BR'), filtro: { kind: 'all' } },
    { rotulo: 'Edições', valor: analise.edicoes.toLocaleString('pt-BR'), tom: 'text-amber-600 dark:text-amber-300', filtro: { kind: 'audit-edits' } },
    { rotulo: 'Exclusões', valor: analise.exclusoes.toLocaleString('pt-BR'), tom: analise.exclusoes > 0 ? 'text-red-600 dark:text-red-300' : 'text-emerald-600 dark:text-emerald-300', filtro: { kind: 'audit-action', value: 'DELETE' } },
    { rotulo: 'Responsáveis', valor: analise.responsaveis.toLocaleString('pt-BR') },
    { rotulo: 'Última atividade', valor: analise.ultima ? new Date(analise.ultima).toLocaleDateString('pt-BR') : '—' },
  ]

  return (
    <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      {cabecalho}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-2 lg:grid-cols-5 xl:col-span-3">
        {numeros.map(n => {
          const ativo = n.filtro ? activeKeys.includes(`${n.filtro.kind}:${n.filtro.value ?? ''}`) : false
          const conteudo = (
            <>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{n.rotulo}</p>
              <p className={cn('mt-1 text-xl font-bold tabular-nums', n.tom ?? 'text-slate-800 dark:text-slate-100')}>{n.valor}</p>
            </>
          )
          const base = 'rounded-xl border bg-white p-3 text-left transition dark:bg-slate-900'
          return n.filtro && onFilter ? (
            <button
              key={n.rotulo}
              type="button"
              aria-pressed={ativo}
              onClick={() => onFilter({ ...n.filtro!, label: n.rotulo })}
              className={cn(base, 'hover:border-blue-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:border-blue-700', ativo ? 'border-blue-500 ring-1 ring-blue-500/60' : 'border-slate-100 dark:border-slate-800')}
            >
              {conteudo}
            </button>
          ) : (
            <div key={n.rotulo} className={cn(base, 'border-slate-100 dark:border-slate-800')}>{conteudo}</div>
          )
        })}
      </div>

      <Painel
        className="lg:col-span-2 xl:col-span-3"
        icon={<Activity className="h-3.5 w-3.5" />}
        titulo="Atividade no período"
        subtitulo={`${analise.ultimos30.toLocaleString('pt-BR')} registros · ${analise.linha.length} dias · arraste para ampliar`}
      >
        <div className="mb-2 flex flex-wrap gap-1.5">
          {analise.series.map(sr => {
            const off = ocultas.has(sr.chave)
            return (
              <button
                key={sr.chave}
                type="button"
                aria-pressed={!off}
                onClick={() => setOcultas(prev => { const n = new Set(prev); if (n.has(sr.chave)) n.delete(sr.chave); else n.add(sr.chave); return n })}
                className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                  off ? 'border-slate-200 text-slate-400 line-through dark:border-slate-700' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200')}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: off ? '#94a3b8' : sr.cor }} />
                {sr.nome}
                <span className="tabular-nums text-slate-400">{sr.total}</span>
              </button>
            )
          })}
        </div>
        <div className="h-56 select-none" role="img" aria-label="Registros de auditoria por dia no período escolhido, uma linha por tipo de ação">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={analise.linha}
              margin={{ top: 6, right: 8, bottom: 0, left: -16 }}
              style={{ cursor: 'crosshair' }}
              onMouseDown={e => { const i = indiceDe(e); if (i !== null) setSelecao({ de: i, ate: i }) }}
              onMouseMove={e => { const i = indiceDe(e); if (i !== null) setSelecao(sel => (sel && sel.ate !== i ? { ...sel, ate: i } : sel)) }}
              onMouseUp={concluirSelecao}
              onMouseLeave={concluirSelecao}
            >
              <CartesianGrid stroke="rgba(148,163,184,0.18)" vertical={false} />
              <XAxis dataKey="dia" tick={TICK} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={28} />
              <YAxis tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
              <Tooltip content={<DicaSeries series={analise.series} ocultas={ocultas} />} cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }} />
              {selecao && selecao.de !== selecao.ate && analise.linha[selecao.de] && analise.linha[selecao.ate] && (
                <ReferenceArea
                  x1={analise.linha[Math.min(selecao.de, selecao.ate)].dia}
                  x2={analise.linha[Math.max(selecao.de, selecao.ate)].dia}
                  fill="#3b82f6"
                  fillOpacity={0.15}
                  stroke="#3b82f6"
                  strokeOpacity={0.5}
                  ifOverflow="visible"
                />
              )}
              {analise.series.filter(sr => !ocultas.has(sr.chave)).map(sr => (
                <Line key={sr.chave} type="monotone" dataKey={sr.chave} name={sr.nome} stroke={sr.cor} strokeWidth={2} dot={false} isAnimationActive={analise.linha.length <= 15} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Painel>

      <Painel icon={<ListChecks className="h-3.5 w-3.5" />} titulo="Tipos de ação" subtitulo="clique para filtrar">
        <RoscaComLegenda
          itens={rankings.acoes.map(a => ({ id: a.chave, label: a.nome, value: a.valor, color: a.cor }))}
          rotuloCentro="registros"
          selectedIds={tiposMarcados}
          onSelect={chave => onFilter?.({ kind: 'audit-action', value: chave, label: ACAO_LABELS[chave] ?? chave, color: COR_ACAO[chave] })}
        />
      </Painel>

      <Painel icon={<Users className="h-3.5 w-3.5" />} titulo="Quem mais registra" subtitulo="clique para filtrar">
        <RoscaComLegenda
          itens={rankings.usuarios.map(u => ({ id: u.chave, label: u.nome, value: u.valor }))}
          rotuloCentro="registros"
          selectedIds={usuariosMarcados}
          onSelect={chave => {
            const u = rankings.usuarios.find(x => x.chave === chave)
            if (u) onFilter?.({ kind: 'audit-user', value: chave, label: `Responsavel: ${u.nome}`, color: '#8b5cf6' })
          }}
        />
      </Painel>

      <Painel icon={<GitPullRequest className="h-3.5 w-3.5" />} titulo="Pedidos de inventário" subtitulo={totalPedidos > 0 ? `${totalPedidos} movimentos` : undefined}>
        {totalPedidos === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">Sem pedidos no período.</p>
        ) : (
          <div className="grid items-center gap-3 sm:grid-cols-[170px_minmax(0,1fr)]">
            <DonutChart items={donutPedidos} totalLabel="movimentos" />
            <ul className="space-y-1.5 text-xs">
              {donutPedidos.map(p => (
                <li key={p.id} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                    {p.label}
                  </span>
                  <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-100">{p.value}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Painel>

    </div>
  )
}
