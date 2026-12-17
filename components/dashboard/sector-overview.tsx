'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  Laptop,
  Loader2,
  MapPin,
  Monitor,
  Phone,
  Smartphone,
  Users,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { DonutChart, donutSlots } from '@/components/charts/donut-chart'
import { useFiltrosNaUrl } from '@/hooks/use-filtros-na-url'

export interface SectorOverviewRow {
  id: string
  nome: string
  descricao: string | null
  ativo: boolean
  created_at: string | null
  counts: {
    colaboradores: number
    maquinas: number
    notebooks: number
    aparelhos: number
    impressoras: number
    ramais: number
    racks: number
  }
}

export interface LocationOverviewScope {
  id: string
  nome: string
  counts: SectorOverviewRow['counts']
  setores: SectorOverviewRow[]
}

const locationColors = ['#2563eb', '#0f766e', '#7c3aed', '#b45309', '#be123c', '#0891b2', '#4d7c0f', '#4338ca', '#a21caf', '#475569']

function getLocationColor(index: number) {
  return locationColors[index % locationColors.length]
}

function pct(value: number, total: number) {
  if (total <= 0) return 0
  return Math.round((value / total) * 100)
}

export function SectorOverview({
  setores,
  locationScopes = [],
  title = 'Setores',
  itemLabel = 'setores',
  collaboratorLabel = 'Colaboradores por setor',
  filterParam = 'setor_id',
}: {
  setores: SectorOverviewRow[]
  locationScopes?: LocationOverviewScope[]
  title?: string
  itemLabel?: string
  collaboratorLabel?: string
  filterParam?: string
}) {
  // O que está selecionado vive no link (?localidade_id=...&setor_id=a,b): dá para copiar, recarregar e voltar.
  const searchParams = useSearchParams()
  // Dá para escolher várias unidades (?localidade_id=a,b); os setores mostrados são a soma delas.
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>(() => idsDoLink(searchParams.get('localidade_id')).filter(id => locationScopes.some(location => location.id === id)))
  const [selectedSectorIds, setSelectedSectorIds] = useState<string[]>(() => {
    const doLink = idsDoLink(searchParams.get(filterParam))
    const idsUnidades = idsDoLink(searchParams.get('localidade_id'))
    const escopo = idsUnidades.length ? juntarSetores(locationScopes.filter(location => idsUnidades.includes(location.id))) : setores
    return doLink.filter(id => escopo.some(row => row.id === id))
  })
  const [locationsOpen, setLocationsOpen] = useState(() => Boolean(searchParams.get('localidade_id')))
  const [pendingHref, setPendingHref] = useState<string | null>(null)
  const selectedLocations = locationScopes.filter(location => selectedLocationIds.includes(location.id))
  const hasLocationSelection = selectedLocationIds.length > 0
  const selectedLocationLabel = selectedLocations.length === 0 ? 'Todas' : selectedLocations.length <= 2 ? selectedLocations.map(l => l.nome).join(' + ') : `${selectedLocations.length} unidades`
  // Unidade escolhida mas sem setores com itens: mostra vazio em vez de voltar para "todas".
  const selectedLocationIndex = selectedLocations[0] ? locationScopes.findIndex(location => location.id === selectedLocations[0].id) : -1
  const selectedLocationColor = selectedLocationIndex >= 0 ? getLocationColor(selectedLocationIndex) : '#64748b'
  const scopedSetores = hasLocationSelection ? juntarSetores(selectedLocations) : setores
  useFiltrosNaUrl({ localidade_id: selectedLocationIds.join(',') || null, [filterParam]: selectedSectorIds.join(',') || null })

  const totals = {
    aparelhos: scopedSetores.reduce((sum, row) => sum + row.counts.aparelhos, 0),
    maquinas: scopedSetores.reduce((sum, row) => sum + row.counts.maquinas, 0),
    ramais: scopedSetores.reduce((sum, row) => sum + row.counts.ramais, 0),
    notebooks: scopedSetores.reduce((sum, row) => sum + row.counts.notebooks, 0),
    colaboradores: scopedSetores.reduce((sum, row) => sum + row.counts.colaboradores, 0),
  }
  const summary = {
    totalSectors: scopedSetores.length,
    sectorItems: [...scopedSetores]
      .sort((a, b) => b.counts.colaboradores - a.counts.colaboradores || a.nome.localeCompare(b.nome, 'pt-BR'))
      .map((row) => ({
        ...row,
        distribution: pct(row.counts.colaboradores, totals.colaboradores),
      })),
    totals,
  }

  const selectedSectors = selectedSectorIds
    .map(id => scopedSetores.find(row => row.id === id))
    .filter((row): row is SectorOverviewRow => Boolean(row))
  const hasSectorSelection = selectedSectors.length > 0
  const displayedSectors = summary.sectorItems
  const maxSectorCount = Math.max(0, ...displayedSectors.map(row => row.counts.colaboradores))
  const donutItems = displayedSectors.map(row => ({ id: row.id, label: row.nome, value: row.counts.colaboradores }))
  const sectorSlots = donutSlots(donutItems)

  const countRows = hasSectorSelection ? selectedSectors : scopedSetores
  const selectedSectorParam = selectedSectorIds.join(',')

  const categories = [
    { label: 'Aparelhos', href: '/aparelhos', value: countRows.reduce((sum, row) => sum + row.counts.aparelhos, 0), total: summary.totals.aparelhos, icon: Smartphone, color: 'bg-cyan-500' },
    { label: 'Máquinas', href: '/maquinas', value: countRows.reduce((sum, row) => sum + row.counts.maquinas, 0), total: summary.totals.maquinas, icon: Monitor, color: 'bg-violet-500' },
    { label: 'Ramais', href: '/ramais', value: countRows.reduce((sum, row) => sum + row.counts.ramais, 0), total: summary.totals.ramais, icon: Phone, color: 'bg-emerald-500' },
    { label: 'Notebooks', href: '/notebooks', value: countRows.reduce((sum, row) => sum + row.counts.notebooks, 0), total: summary.totals.notebooks, icon: Laptop, color: 'bg-indigo-500' },
    { label: 'Colaboradores', href: '/colaboradores', value: countRows.reduce((sum, row) => sum + row.counts.colaboradores, 0), total: summary.totals.colaboradores, icon: Users, color: 'bg-blue-500' },
  ]

  function toggleSectorSelection(sector: SectorOverviewRow) {
    setSelectedSectorIds(currentIds => {
      const nextIds = currentIds.includes(sector.id)
        ? currentIds.filter(id => id !== sector.id)
        : [...currentIds, sector.id]

      notifyFocusChange(nextIds, scopedSetores, selectedLocationLabel)
      return nextIds
    })
  }

  function clearSelection() {
    setSelectedSectorIds([])
    notifyFocusChange([], scopedSetores)
  }

  // Clicar numa unidade marca/desmarca (várias ao mesmo tempo); "Todas" limpa. Setores marcados que saem do escopo caem.
  function selectLocation(locationId: string | null) {
    const proximas = locationId === null
      ? []
      : selectedLocationIds.includes(locationId) ? selectedLocationIds.filter(id => id !== locationId) : [...selectedLocationIds, locationId]
    setSelectedLocationIds(proximas)
    const escopo = proximas.length ? juntarSetores(locationScopes.filter(location => proximas.includes(location.id))) : setores
    setSelectedSectorIds(atuais => atuais.filter(id => escopo.some(row => row.id === id)))
    notifyFocusChange([], escopo, proximas.length ? locationScopes.filter(l => proximas.includes(l.id)).map(l => l.nome).join(' + ') : null)
  }

  function buildCategoryHref(href: string) {
    const params = new URLSearchParams()
    if (selectedSectorParam) params.set(filterParam, selectedSectorParam)
    if (hasLocationSelection) params.set('localidade_id', selectedLocationIds.join(','))
    const query = params.toString()
    if (!query) return href
    return `${href}?${query}`
  }

  return (
    <section className="mb-6 rounded-xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase text-slate-400">Overview geral</p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
        </div>
      </div>

      {locationScopes.length > 0 && (
        <div className="mb-4 rounded-lg border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <button
              type="button"
              onClick={() => setLocationsOpen(value => !value)}
              aria-expanded={locationsOpen}
              className="flex min-w-0 flex-1 items-center gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-500" />
              <span className="h-2 w-2 shrink-0 rounded-full transition-colors" style={{ backgroundColor: selectedLocationColor }} />
              <span className="truncate text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                {selectedLocationIds.length > 1 ? 'Unidades' : 'Unidade'}: {selectedLocationLabel}
              </span>
              <ChevronDown className={cn('ml-auto h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200', locationsOpen && 'rotate-180')} />
            </button>
            <AnimatePresence initial={false}>
              {hasLocationSelection && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => selectLocation(null)}
                  aria-label="Limpar unidade"
                  className="flex shrink-0 items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-600 transition hover:bg-blue-500/20 dark:text-blue-400"
                >
                  <X className="h-3 w-3" />
                  Todas
                </motion.button>
              )}
            </AnimatePresence>
          </div>
          <AnimatePresence initial={false}>
            {locationsOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="overflow-hidden"
              >
                <div className="grid gap-2 border-t border-slate-100 p-3 dark:border-slate-800 sm:grid-cols-2 xl:grid-cols-4">
                  {[{ id: null as string | null, nome: 'Todas', detalhe: 'Visão geral do inventário', cor: '#64748b', setores: null as number | null }, ...locationScopes.map((location, index) => ({
                    id: location.id as string | null,
                    nome: location.nome,
                    detalhe: `${(location.counts.maquinas + location.counts.notebooks + location.counts.aparelhos + location.counts.impressoras + location.counts.ramais + location.counts.racks).toLocaleString('pt-BR')} ativos · ${location.counts.colaboradores.toLocaleString('pt-BR')} colaboradores ativos`,
                    cor: getLocationColor(index),
                    setores: location.setores.length as number | null,
                  }))].map(option => {
                    const selected = option.id === null ? !hasLocationSelection : selectedLocationIds.includes(option.id)
                    return (
                      <button
                        key={option.id ?? 'todas'}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => selectLocation(option.id)}
                        className={cn(
                          'group relative rounded-lg border border-l-4 px-3 py-2 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                          selected
                            ? 'border-blue-500/60 bg-blue-50 ring-1 ring-blue-500/60 dark:bg-blue-950/30'
                            : 'border-transparent bg-white hover:bg-blue-50 dark:bg-slate-900 dark:hover:bg-blue-950/20'
                        )}
                        style={{ borderLeftColor: option.cor }}
                      >
                        <span className="mb-1 flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: option.cor }} />
                            <span className="truncate">{option.nome}</span>
                          </span>
                          {option.setores !== null && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                              {option.setores} {option.setores === 1 ? 'setor' : 'setores'}
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] text-slate-400">{option.detalhe}</span>
                      </button>
                    )
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}


      {/* Rosca + lista no mesmo card: o centro mostra o total (ou a fatia sob o mouse), não
          "N setores". Até 6 cores; o resto vira "Outros". A barra de cada linha tem a cor da fatia. */}
      <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <SectionTitle icon={<Users className="h-3.5 w-3.5" />} label={collaboratorLabel} />
          <span className="text-[11px] text-slate-400">Clique em um setor para filtrar</span>
        </div>
        {displayedSectors.length > 0 ? (
          <div className="mt-3 grid items-center gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
          <DonutChart
            items={donutItems}
            totalLabel="colaboradores"
            selectedIds={selectedSectorIds}
            onSelect={id => {
              const sector = scopedSetores.find(row => row.id === id)
              if (sector) toggleSectorSelection(sector)
            }}
          />
          <div className="grid gap-x-4 gap-y-1 md:grid-cols-2 xl:grid-cols-3">
            {displayedSectors.map(sector => {
              const selected = selectedSectorIds.includes(sector.id)
              const width = maxSectorCount > 0 ? (sector.counts.colaboradores / maxSectorCount) * 100 : 0
              return (
                <button
                  key={sector.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleSectorSelection(sector)}
                  className={cn(
                    'group w-full rounded-md px-2 py-1.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                    selected
                      ? 'bg-blue-50 ring-1 ring-blue-500/60 dark:bg-blue-950/30'
                      : hasSectorSelection
                        ? 'opacity-60 hover:bg-white hover:opacity-100 dark:hover:bg-slate-900'
                        : 'hover:bg-white dark:hover:bg-slate-900'
                  )}
                >
                  <span className="flex items-start justify-between gap-3 text-xs">
                    <span className="min-w-0 break-words font-medium text-slate-700 dark:text-slate-200">{sector.nome}</span>
                    <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{sector.counts.colaboradores}</span>
                      {' · '}{sector.distribution}%
                    </span>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800">
                    <span
                      className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', sectorSlots.get(sector.id)?.bg)}
                      style={{ width: `${width}%` }}
                    />
                  </span>
                </button>
              )
            })}
          </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-400">Sem dados para compor {itemLabel}.</p>
        )}
      </div>

      {/* Sem filtro, este resumo repetia os cards de ativos logo abaixo (com números diferentes,
          pois só conta itens com setor). Aparece só com setor ou unidade selecionados. */}
      {(hasSectorSelection || hasLocationSelection) && (
      <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="mb-3 flex items-center justify-between gap-3">
          <SectionTitle icon={<Activity className="h-3.5 w-3.5" />} label={hasSectorSelection ? 'Resumo da seleção' : `Resumo · ${selectedLocationLabel}`} />
          {hasSectorSelection && (
            <button
              type="button"
              onClick={clearSelection}
              className="text-[11px] font-medium text-blue-600 transition hover:text-blue-700 dark:text-blue-400"
            >
              Limpar seleção
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {categories.map(category => {
          const Icon = category.icon
          const share = pct(category.value, category.total)
          const href = buildCategoryHref(category.href)
          const canRedirect = category.value > 0
          const pending = pendingHref === href
          const cardClassName = cn(
            'group min-w-0 rounded-lg bg-white px-3 py-2.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-slate-900',
            canRedirect
              ? 'hover:bg-blue-50 dark:hover:bg-blue-950/20'
              : 'cursor-not-allowed opacity-55'
          )
          // Rótulo em cima, número embaixo: "COLABORADORES 148 ↗" não cabe numa linha em card estreito.
          // A fatia (% do total) só existe com setores selecionados; sem seleção seria sempre 100%.
          const content = (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-[11px] font-semibold uppercase text-slate-400">
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white', category.color)}>
                    <Icon className="h-3 w-3" />
                  </span>
                  <span className="truncate">{category.label}</span>
                </span>
                {pending
                  ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-500" />
                  : canRedirect && <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-hover:text-blue-500" />
                }
              </div>
              <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 text-xl font-bold text-slate-900 dark:text-white">
                {category.value.toLocaleString('pt-BR')}
                {hasSectorSelection && (
                  <span className="text-[11px] font-medium text-slate-400">
                    {share}% de {category.total.toLocaleString('pt-BR')}
                  </span>
                )}
              </p>
              {hasSectorSelection && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div className="h-full rounded-full bg-blue-500 transition-[width] duration-500 ease-out" style={{ width: `${share}%` }} />
                </div>
              )}
            </>
          )

          if (!canRedirect) {
            return (
              <div key={category.label} className={cardClassName} aria-disabled="true">
                {content}
              </div>
            )
          }

          return (
            <Link
              key={category.label}
              href={href}
              onClick={() => setPendingHref(href)}
              className={cardClassName}
            >
              {content}
            </Link>
          )
        })}
        </div>
      </div>
      )}
    </section>
  )
}

function idsDoLink(valor: string | null) {
  return (valor ?? '').split(',').map(id => id.trim()).filter(Boolean)
}

/** Soma os setores de várias unidades (o mesmo setor em duas unidades vira uma linha só, com as contagens somadas). */
function juntarSetores(unidades: LocationOverviewScope[]): SectorOverviewRow[] {
  const porId = new Map<string, SectorOverviewRow>()
  for (const unidade of unidades) {
    for (const setor of unidade.setores) {
      const atual = porId.get(setor.id)
      if (!atual) { porId.set(setor.id, { ...setor, counts: { ...setor.counts } }); continue }
      for (const chave of Object.keys(setor.counts) as Array<keyof SectorOverviewRow['counts']>) atual.counts[chave] += setor.counts[chave]
    }
  }
  return [...porId.values()]
}

function notifyFocusChange(..._args: [string[], SectorOverviewRow[], (string | null)?]) {
  // Sem notificação: o próprio overview já mostra o que está selecionado.
  void _args
}

function SectionTitle({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-400">
      {icon}
      <span>{label}</span>
    </div>
  )
}
