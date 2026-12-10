'use client'

import { useState } from 'react'
import Link from 'next/link'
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
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { DonutChart, donutSlots } from '@/components/charts/donut-chart'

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

const chartColors = [
  '#3b82f6',
  '#8b5cf6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#14b8a6',
  '#6366f1',
  '#ec4899',
  '#84cc16',
  '#f97316',
  '#22c55e',
  '#0ea5e9',
  '#a855f7',
  '#eab308',
  '#f43f5e',
]

const locationColors = [
  '#2563eb',
  '#0f766e',
  '#7c3aed',
  '#b45309',
  '#be123c',
  '#0891b2',
  '#4d7c0f',
  '#4338ca',
  '#a21caf',
  '#475569',
]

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
  const [selectedSectorIds, setSelectedSectorIds] = useState<string[]>([])
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const [locationsOpen, setLocationsOpen] = useState(false)
  const [pendingHref, setPendingHref] = useState<string | null>(null)
  const selectedLocation = locationScopes.find(location => location.id === selectedLocationId) ?? null
  const selectedLocationIndex = selectedLocation ? locationScopes.findIndex(location => location.id === selectedLocation.id) : -1
  const selectedLocationColor = selectedLocationIndex >= 0 ? getLocationColor(selectedLocationIndex) : '#64748b'
  const scopedSetores = selectedLocation?.setores ?? setores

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

      notifyFocusChange(nextIds, scopedSetores, selectedLocation?.nome ?? null)
      return nextIds
    })
  }

  function clearSelection() {
    setSelectedSectorIds([])
    notifyFocusChange([], scopedSetores)
  }

  function selectLocation(locationId: string | null) {
    setSelectedLocationId(locationId)
    setSelectedSectorIds([])
    notifyFocusChange([], scopedSetores, locationScopes.find(location => location.id === locationId)?.nome ?? null)
  }

  function buildCategoryHref(href: string) {
    const params = new URLSearchParams()
    if (selectedSectorParam) params.set(filterParam, selectedSectorParam)
    if (selectedLocationId) params.set('localidade_id', selectedLocationId)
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
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
          <Activity className="h-4 w-4" />
        </span>
      </div>

      {locationScopes.length > 0 && (
        <div className="mb-4 rounded-lg border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={() => setLocationsOpen(value => !value)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
          >
            <span className="flex min-w-0 items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-500" />
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: selectedLocationColor }} />
              <span className="truncate text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                Unidade: {selectedLocation?.nome ?? 'Todas'}
              </span>
            </span>
            <span className="flex items-center gap-3">
            {selectedLocation && (
              <span
                onClick={(event) => {
                  event.stopPropagation()
                  selectLocation(null)
                }}
                className="text-[11px] font-medium text-blue-600 transition hover:text-blue-700 dark:text-blue-400"
              >
                Todas as unidades
              </span>
            )}
              <ChevronDown className={cn('h-3.5 w-3.5 text-slate-400 transition', locationsOpen && 'rotate-180')} />
            </span>
          </button>
          {locationsOpen && (
          <div className="grid gap-2 border-t border-slate-100 p-3 dark:border-slate-800 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => selectLocation(null)}
              className={cn(
                'relative rounded-lg border border-l-4 bg-white px-3 py-2 text-left transition focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900',
                !selectedLocationId
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20'
                  : 'border-transparent hover:bg-blue-50 dark:hover:bg-blue-950/20'
              )}
              style={{ borderLeftColor: '#64748b' }}
            >
              {!selectedLocationId && (
                <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-blue-500 text-[10px] font-bold text-white">
                  x
                </span>
              )}
              <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <span className="h-2 w-2 rounded-full bg-slate-500" />
                Todas
              </span>
              <span className="text-[11px] text-slate-400">Visão geral do inventário</span>
            </button>
            {locationScopes.map((location, index) => {
              const selected = selectedLocationId === location.id
              const totalAssets = location.counts.maquinas + location.counts.notebooks + location.counts.aparelhos + location.counts.impressoras + location.counts.ramais + location.counts.racks
              const locationColor = getLocationColor(index)
              return (
                <button
                  key={location.id}
                  type="button"
                  onClick={() => selectLocation(selected ? null : location.id)}
                  className={cn(
                    'relative rounded-lg border border-l-4 bg-white px-3 py-2 text-left transition focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900',
                    selected
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20'
                      : 'border-transparent hover:bg-blue-50 dark:hover:bg-blue-950/20'
                  )}
                  style={{ borderLeftColor: locationColor }}
                >
                  {selected && (
                    <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-blue-500 text-[10px] font-bold text-white">
                      x
                    </span>
                  )}
                  <span className="mb-1 flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: locationColor }} />
                      <span className="truncate">{location.nome}</span>
                    </span>
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                      {location.setores.length} setores
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {totalAssets.toLocaleString('pt-BR')} ativos · {location.counts.colaboradores.toLocaleString('pt-BR')} colaboradores ativos
                  </span>
                </button>
              )
            })}
          </div>
          )}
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
      {(hasSectorSelection || selectedLocation) && (
      <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="mb-3 flex items-center justify-between gap-3">
          <SectionTitle icon={<Activity className="h-3.5 w-3.5" />} label={hasSectorSelection ? 'Resumo da seleção' : `Resumo · ${selectedLocation?.nome ?? ''}`} />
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
