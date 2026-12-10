'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  HardDrive,
  X,
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  GitPullRequest,
  Layers3,
  MapPin,
  MessageSquare,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { cn, formatDate } from '@/lib/utils'
import type { AlocacaoAtiva } from '@/types'
import { ACAO_LABELS, type AuditLog } from '@/lib/audit-constants'
import { OverviewExportMenu, type OverviewExportConfig } from '@/components/tables/overview-export-menu'
import { DonutChart, donutSlots, type DonutItem } from '@/components/charts/donut-chart'

type DeviceOverviewAllocation = Omit<AlocacaoAtiva, 'colaborador'> & {
  colaborador?: AlocacaoAtiva['colaborador']
}

export interface DeviceOverviewItem {
  id: string
  nome_host?: string | null
  identificador?: string | null
  setor?: string | null
  setor_nome?: string | null
  localidade_id?: string | null
  localidade_nome?: string | null
  modelo?: string | null
  tipo?: number | string | null
  chip?: boolean | null
  endereco_ip?: string | null
  endereco_mac?: string | null
  status?: boolean | null
  fabricante?: string | null
  categoria?: string | null
  processador?: string | null
  memoria?: string | null
  memoria_ram?: string | null
  armazenamento?: string | null
  numero_patrimonio?: string | null
  patrimonio_cpu?: string | null
  patrimonio_monitor?: string | null
  numero_ramal?: string | null
  prefixo_telefonico?: string | null
  disponibilidade?: string | null
  fila?: boolean | null
  senha_acesso?: string | null
  emprestado?: boolean | null
  created_at?: string | null
  data_revisao?: string | null
  ultima_revisao?: string | null
  alocacao_ativa?: DeviceOverviewAllocation | null
  alocacoes_ativas?: DeviceOverviewAllocation[]
}

export interface OverviewFilter {
  kind: string
  value?: string
  label?: string
  color?: string
  tone?: 'default' | 'success' | 'warning' | 'danger'
}

interface OverviewMetric {
  label: string
  value: string
  icon: ReactNode
  tone?: 'default' | 'success' | 'warning' | 'danger'
  filter?: OverviewFilter
}

interface OverviewListItem {
  label: string
  value: string
  detail?: string
  /** Largura da barra (0-100). Com barra, a linha não mostra bolinha: a cor vai na barra. */
  meter?: number
  /** Classe de cor da barra (a mesma da fatia na rosca). Padrão: azul. */
  meterClassName?: string
  color?: string
  tone?: 'default' | 'success' | 'warning' | 'danger'
  filter?: OverviewFilter
}

/** Ponto de atenção calculado no servidor (/api/pontos-atencao). */
export interface AttentionPoint {
  kind: string
  label: string
  detail: string
  tone: 'warning' | 'danger'
  ids: string[]
}

/**
 * Cards dos pontos do servidor, contando só os registros no escopo (unidade) atual.
 * Pontos zerados somem (menos ruído), exceto o que estiver selecionado, para dar
 * para desmarcar.
 */
function attentionCards(points: AttentionPoint[] | undefined, scopeIds: Set<string>, activeKeys: Set<string>): OverviewListItem[] {
  return (points ?? [])
    .map(point => {
      const count = point.ids.filter(id => scopeIds.has(id)).length
      return { point, count }
    })
    .filter(({ point, count }) => count > 0 || activeKeys.has(getOverviewFilterKey({ kind: point.kind })))
    .map(({ point, count }) => ({
      label: point.label,
      value: count.toLocaleString('pt-BR'),
      detail: point.detail,
      tone: count > 0 ? point.tone : 'success',
      filter: { kind: point.kind },
    }))
}

interface OverviewListSection {
  title: string
  icon?: ReactNode
  /** Rosca exibida ao lado da lista (mesmos itens, mesmas cores). */
  chart?: ReactNode
  /** Rosca gerada a partir dos itens, clicável (mesmos filtros dos cards). */
  donutLabel?: string
  items: OverviewListItem[]
  emptyMessage: string
  layout?: 'full' | 'half'
}

interface ActiveOverviewFilterState {
  kind: string
  /** As páginas passam o predicado do filtro; usado para montar as listas por faceta. */
  predicate?: (item: any) => boolean
  value?: string
  label?: string
  color?: string
  tone?: 'default' | 'success' | 'warning' | 'danger'
}

interface DeviceOverviewPanelProps<T extends DeviceOverviewItem> {
  title: string
  total: number
  items: T[]
  /** Base sem os filtros do overview, para as listas por faceta (multi-seleção). */
  facetItems?: T[]
  attention?: AttentionPoint[]
  accentClassName: string
  activeFilters?: ActiveOverviewFilterState[]
  isLoading?: boolean
  onFilter?: (filter: OverviewFilter) => void
  exportConfig?: OverviewExportConfig<any>
}

interface ImpressoraOverviewPanelProps {
  attention?: AttentionPoint[]
  total: number
  facetItems?: ImpressoraOverviewPanelProps['items']
  items: Array<{
    id: string
    nome_host: string | null
    fabricante: string | null
    modelo: string | null
    numero_serie: string | null
    endereco_ip: string | null
    andar: string | null
    setor_id?: string | null
    setor_nome?: string | null
    localidade_id?: string | null
    localidade_nome?: string | null
    revisao: string | null
    status: boolean | null
  }>
  activeFilters?: ActiveOverviewFilterState[]
  isLoading?: boolean
  onFilter?: (filter: OverviewFilter) => void
  exportConfig?: OverviewExportConfig<any>
}

interface RackOverviewPanelProps {
  total: number
  facetItems?: RackOverviewPanelProps['items']
  items: Array<{
    id: string
    nome_switch: string | null
    localizacao: string | null
    localidade_id?: string | null
    localidade_nome?: string | null
    quantidade_portas: number | null
    portas_em_uso: number | null
    portas_livres: number | null
    created_at: string | null
  }>
  activeFilters?: ActiveOverviewFilterState[]
  isLoading?: boolean
  onFilter?: (filter: OverviewFilter) => void
  exportConfig?: OverviewExportConfig<any>
}

interface ColaboradorOverviewPanelProps {
  attention?: AttentionPoint[]
  total: number
  facetItems?: ColaboradorOverviewPanelProps['items']
  items: Array<{
    id: string
    setor_nome?: string | null
    localidade_id?: string | null
    localidade_nome?: string | null
    status: string
    alocacoes_maquinas_ativas?: number
    alocacoes_notebooks_ativas?: number
    alocacoes_aparelhos_ativas?: number
    alocacoes_ramais_ativas?: number
  }>
  metricTotal?: number
  metricItems?: Array<{
    id: string
    setor_nome?: string | null
    localidade_id?: string | null
    localidade_nome?: string | null
    status: string
    alocacoes_maquinas_ativas?: number
    alocacoes_notebooks_ativas?: number
    alocacoes_aparelhos_ativas?: number
    alocacoes_ramais_ativas?: number
  }>
  activeFilters?: ActiveOverviewFilterState[]
  isLoading?: boolean
  onFilter?: (filter: OverviewFilter) => void
  exportConfig?: OverviewExportConfig<any>
}

interface AuditOverviewPanelProps {
  total: number
  items: AuditLog[]
  activeFilters?: ActiveOverviewFilterState[]
  isLoading?: boolean
  onFilter?: (filter: OverviewFilter) => void
  exportConfig?: OverviewExportConfig<any>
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

function getSetor(item: DeviceOverviewItem) {
  return item.setor_nome || item.setor || item.alocacao_ativa?.colaborador?.setor_rel?.nome || 'Sem setor'
}

function getLocalidade(item: { localidade_id?: string | null; localidade_nome?: string | null }) {
  const label = typeof item.localidade_nome === 'string' ? item.localidade_nome.trim() : ''
  return label || 'Sem localidade'
}

function buildLocationScopes<T extends { localidade_id?: string | null; localidade_nome?: string | null }>(items: T[]) {
  const map = items.reduce((scopeMap, item) => {
      const id = item.localidade_id ?? '__sem_localidade__'
      const current = scopeMap.get(id) ?? {
        id,
        label: getLocalidade(item),
        total: 0,
      }
      current.total += 1
      if (current.label === 'Sem localidade') current.label = getLocalidade(item)
      scopeMap.set(id, current)
      return scopeMap
    }, new Map<string, { id: string; label: string; total: number }>())

  return Array.from(map.values()).sort((a, b) => b.total - a.total || String(a.label ?? '').localeCompare(String(b.label ?? '')))
}

function filterByLocation<T extends { localidade_id?: string | null }>(items: T[], locationId: string | null) {
  if (!locationId) return items
  if (locationId === '__sem_localidade__') return items.filter(item => !item.localidade_id)
  return items.filter(item => item.localidade_id === locationId)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function getTextField(source: unknown, keys: string[]) {
  if (!isRecord(source)) return null

  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number') return String(value)
  }

  const localidade = source.localidade
  if (isRecord(localidade)) {
    for (const key of keys) {
      const value = localidade[key]
      if (typeof value === 'string' && value.trim()) return value.trim()
      if (typeof value === 'number') return String(value)
    }
  }

  return null
}

function getAuditSnapshotText(log: AuditLog, keys: string[]) {
  return getTextField(log.dados_novos, keys) ?? getTextField(log.dados_anteriores, keys)
}

export function getAuditLocalidadeId(log: AuditLog) {
  return getAuditSnapshotText(log, ['localidade_id', 'localidadeId', 'unidade_id', 'unidadeId'])
}

export function getAuditLocalidadeNome(log: AuditLog) {
  return getAuditSnapshotText(log, ['localidade_nome', 'localidadeNome', 'nome', 'unidade_nome', 'unidadeNome'])
}

function getRevisionDate(item: DeviceOverviewItem) {
  return item.data_revisao || item.ultima_revisao || item.created_at || null
}

function isAllocated(item: DeviceOverviewItem) {
  return (item.alocacoes_ativas?.length ?? 0) > 0 || Boolean(item.alocacao_ativa)
}

function isBorrowed(item: DeviceOverviewItem) {
  return item.emprestado === true
}

function isOccupied(item: DeviceOverviewItem) {
  return isAllocated(item) || isBorrowed(item)
}

function hasMissingNotebookData(item: DeviceOverviewItem) {
  return [
    item.modelo,
    item.fabricante,
    item.categoria,
    item.processador,
    item.memoria,
    item.armazenamento,
    item.numero_patrimonio,
    item.setor_nome,
  ].some(missing)
}

function hasMissingPhoneData(item: DeviceOverviewItem) {
  return [
    item.modelo,
    item.tipo,
    item.endereco_ip,
    item.endereco_mac,
    item.setor_nome,
  ].some(missing)
}

function hasMissingMachineData(item: DeviceOverviewItem) {
  return [
    item.nome_host,
    item.identificador,
    item.fabricante,
    item.modelo,
    item.categoria,
    item.processador,
    item.memoria_ram ?? item.memoria,
    item.armazenamento,
    item.endereco_ip,
    item.patrimonio_cpu,
    item.setor_nome,
  ].some(missing)
}

function isBackupMachine(item: DeviceOverviewItem) {
  return item.categoria === 'Backup'
}

function hasMissingExtensionData(item: DeviceOverviewItem) {
  return [
    item.numero_ramal,
    item.setor_nome,
  ].some(missing)
}

function hasWhatsapp(item: DeviceOverviewItem) {
  return item.alocacao_ativa?.whatsapp === true || (item.alocacoes_ativas ?? []).some(allocation => allocation.whatsapp === true)
}

function pct(value: number, total: number) {
  if (total <= 0) return 0
  return Math.round((value / total) * 100)
}

function getOverviewFilterKey(filter: { kind: string; value?: string }) {
  return `${filter.kind}:${filter.value ?? ''}`
}

function getFilterColor(filter?: { color?: string; tone?: 'default' | 'success' | 'warning' | 'danger' }) {
  if (filter?.color) return filter.color
  if (filter?.tone === 'success') return '#10b981'
  if (filter?.tone === 'warning') return '#f59e0b'
  if (filter?.tone === 'danger') return '#ef4444'
  return '#3b82f6'
}

function getSectorColor(seed: string) {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 9973
  }
  return chartColors[hash % chartColors.length]
}

function getDistinctColor(index: number) {
  const hue = (index * 137.508) % 360
  return `hsl(${hue.toFixed(1)} 84% 52%)`
}

function getLocationColor(index: number) {
  return locationColors[index % locationColors.length]
}

function applyDistinctColors<T extends { label?: string; color?: string }>(items: T[]) {
  const used = new Set<string>()
  return items.map((item, index) => {
    let color = item.color ?? getSectorColor(item.label ?? String(index))
    let attempt = index
    while (used.has(color)) {
      color = getDistinctColor(attempt)
      attempt += 1
    }
    used.add(color)
    return { ...item, color }
  })
}

function withRankedMeter<T extends { label: string; value: string; distribution: number }>(items: T[]) {
  const max = Math.max(0, ...items.map(item => item.distribution))
  const slots = donutSlots(toDonutItems(items))
  return items.map(item => ({
    ...item,
    meter: max > 0 ? (item.distribution / max) * 100 : 0,
    meterClassName: slots.get(item.label)?.bg,
  }))
}

function toDonutItems(items: Array<{ label: string; value: string | number }>): DonutItem[] {
  return items.map(item => ({ id: item.label, label: item.label, value: Number(item.value) || 0 }))
}

/**
 * Filtro por faceta: a lista de um tipo (ex.: setores) é montada com TODOS os filtros
 * ativos, menos os do próprio tipo. Assim selecionar um setor não some com os outros,
 * e dá para marcar vários (como antes). Sem a base completa, usa os itens já filtrados.
 */
function facetSource<T>(all: T[] | undefined, filtered: T[], filters: ActiveOverviewFilterState[], ignoreKinds: string[] | ((kind: string) => boolean)): T[] {
  if (!all) return filtered
  const ignore = typeof ignoreKinds === 'function' ? ignoreKinds : (kind: string) => ignoreKinds.includes(kind)
  const relevant = filters.filter(filter => !ignore(filter.kind) && filter.kind !== 'location')
  if (relevant.some(filter => !filter.predicate)) return filtered
  const groups = new Map<string, ActiveOverviewFilterState[]>()
  for (const filter of relevant) groups.set(filter.kind, [...(groups.get(filter.kind) ?? []), filter])
  if (groups.size === 0) return all
  return all.filter(item => Array.from(groups.values()).every(group => group.some(filter => filter.predicate!(item))))
}

const ATTENTION_FILTER_KINDS = new Set([
  'machine-missing-data', 'notebook-missing-data', 'phone-missing-data', 'extension-missing-data',
  'phone-with-chip', 'extension-with-whatsapp', 'extension-queue',
  'printer-stale', 'printer-no-revision', 'printer-missing-data', 'printer-no-ip', 'printer-no-sector', 'printer-no-identity',
  'rack-critical', 'rack-missing-ports', 'rack-missing-used',
])

function isAttentionFilterKind(kind: string) {
  return kind.startsWith('attention:') || ATTENTION_FILTER_KINDS.has(kind)
}

function missing(value: unknown) {
  return value === null || value === undefined || value === ''
}

function daysSince(value?: string | null) {
  if (!value) return null
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return null
  return Math.floor((Date.now() - time) / 86_400_000)
}

function groupByLabel<T>(items: T[], getLabel: (item: T) => string, total: number) {
  const grouped = Array.from(
    items.reduce((map, item) => {
      const label = getLabel(item)
      map.set(label, (map.get(label) ?? 0) + 1)
      return map
    }, new Map<string, number>())
  )
    .map(([label, count]) => ({
      label,
      value: String(count),
      detail: `${pct(count, total)}% do total`,
      color: getSectorColor(label),
      distribution: pct(count, total),
    }))
    .sort((a, b) => Number(b.value) - Number(a.value))

  return applyDistinctColors(grouped)
}

function groupAuditUsers(items: AuditLog[], total: number) {
  const grouped = Array.from(
    items.reduce((map, item) => {
      const key = item.usuario_id || item.usuario_nome || 'Sem responsavel'
      const current = map.get(key)
      if (current) {
        current.count += 1
      } else {
        map.set(key, {
          label: item.usuario_nome || 'Sem responsavel',
          filterValue: item.usuario_id || item.usuario_nome || 'Sem responsavel',
          count: 1,
        })
      }
      return map
    }, new Map<string, { label: string; filterValue: string; count: number }>())
  )
    .map(([, item]) => ({
      label: item.label,
      value: String(item.count),
      detail: `${pct(item.count, total)}% do total`,
      color: getSectorColor(item.filterValue),
      distribution: pct(item.count, total),
      filterValue: item.filterValue,
    }))
    .sort((a, b) => Number(b.value) - Number(a.value))

  return applyDistinctColors(grouped)
}

function latestDate(values: Array<string | null | undefined>) {
  return values
    .filter(Boolean)
    .sort((a, b) => new Date(String(b)).getTime() - new Date(String(a)).getTime())[0]
}

function OverviewShell({
  title,
  accentClassName,
  icon,
  metrics,
  listTitle,
  listItems,
  emptyMessage,
  listSections,
  beforeContent,
  activeFilters,
  onFilter,
  exportConfig,
  isLoading = false,
}: {
  title: string
  accentClassName: string
  icon: ReactNode
  metrics: OverviewMetric[]
  listTitle?: string
  listItems?: OverviewListItem[]
  emptyMessage?: string
  listSections?: OverviewListSection[]
  beforeContent?: ReactNode
  activeFilters?: ActiveOverviewFilterState[]
  onFilter?: (filter: OverviewFilter) => void
  exportConfig?: OverviewExportConfig<any>
  isLoading?: boolean
}) {
  const sections: OverviewListSection[] = listSections ?? [{
    title: listTitle ?? '',
    icon: <Activity className="h-3.5 w-3.5" />,
    items: listItems ?? [],
    emptyMessage: emptyMessage ?? 'Sem dados para compor este painel.',
  }]
  const activeFilterKeys = new Set((activeFilters ?? []).map(getOverviewFilterKey))

  return (
    <section className="mb-5 rounded-xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Overview geral</p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
          {exportConfig && <OverviewExportMenu config={exportConfig} />}
          <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg text-white', accentClassName)}>
            {icon}
          </span>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
      {isLoading ? (
        <motion.div
          key="overview-loading"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          <OverviewLoading accentClassName={accentClassName} />
        </motion.div>
      ) : (
        <motion.div
          key="overview-content"
          className="space-y-4"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8, transition: { duration: 0.1 } }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {beforeContent}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            {metrics.map(metric => (
              <Metric
                key={metric.label}
                {...metric}
                isSelected={metric.filter ? activeFilterKeys.has(getOverviewFilterKey(metric.filter)) : false}
                onFilter={onFilter}
              />
            ))}
          </div>

          <div className="grid gap-3">
            <div className="grid gap-3 xl:grid-cols-2">
              {sections.map((section) => (
                <div
                  key={section.title}
                  className={cn(
                    'rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40',
                    section.layout !== 'half' && 'xl:col-span-2'
                  )}
                >
                  <SectionTitle icon={section.icon ?? <Activity className="h-3.5 w-3.5" />} label={section.title} />
                  {section.items.length > 0 ? (
                    <div className={cn('mt-3', (section.chart || section.donutLabel) && 'grid items-center gap-4 lg:grid-cols-[200px_minmax(0,1fr)]')}>
                    {section.chart ?? (section.donutLabel ? (
                      <DonutChart
                        items={toDonutItems(section.items)}
                        totalLabel={section.donutLabel}
                        selectedIds={section.items.filter(item => item.filter && activeFilterKeys.has(getOverviewFilterKey(item.filter))).map(item => item.label)}
                        onSelect={label => {
                          const target = section.items.find(item => item.label === label)
                          if (target?.filter) onFilter?.(target.filter)
                        }}
                      />
                    ) : null)}
                    <div className={cn('grid gap-2 sm:grid-cols-2', section.layout === 'half' ? '2xl:grid-cols-3' : (section.chart || section.donutLabel) ? 'xl:grid-cols-3' : 'lg:grid-cols-3 2xl:grid-cols-4')}>
                      {section.items.map((item) => (
                        <OverviewListCard
                          key={item.label}
                          item={item}
                          isSelected={item.filter ? activeFilterKeys.has(getOverviewFilterKey(item.filter)) : false}
                          onFilter={onFilter}
                        />
                      ))}
                    </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-slate-400">{section.emptyMessage}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </section>
  )
}

function LocationScopeAccordion({
  locations,
  selectedLocationId,
  onSelect,
}: {
  locations: Array<{ id: string; label: string; total: number }>
  selectedLocationId: string | null
  onSelect: (location: { id: string; label: string } | null) => void
}) {
  const [open, setOpen] = useState(false)
  const safeLocations = locations.map((location, index) => ({
    id: location.id ?? `__localidade_${index}`,
    label: location.label || 'Sem localidade',
    total: Number.isFinite(location.total) ? location.total : 0,
    color: getLocationColor(index),
  }))
  const selectedLocation = safeLocations.find(location => location.id === selectedLocationId)
  const allLocationsTotal = safeLocations.reduce((sum, location) => sum + location.total, 0)

  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
      >
        <span className="flex min-w-0 items-center gap-2">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-500" />
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: selectedLocation?.color ?? '#64748b' }}
          />
          <span className="truncate text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
            Unidade: {selectedLocation?.label ?? 'Todas'}
          </span>
        </span>
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-slate-400 transition', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0, y: -4 }}
          animate={{ opacity: 1, height: 'auto', y: 0 }}
          exit={{ opacity: 0, height: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
        >
        <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() => onSelect(null)}
            className={cn(
              'relative rounded-md border border-l-4 px-3 py-2 text-left text-xs transition-[background-color,border-color,color] duration-200 ease-out focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500',
              !selectedLocationId
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
                : 'border-transparent bg-white text-slate-600 hover:bg-blue-50 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-blue-950/20'
            )}
            style={{ borderLeftColor: '#64748b' }}
          >
            {!selectedLocationId && (
              <X aria-hidden className="crc-pop pointer-events-none absolute right-1.5 top-1.5 h-3.5 w-3.5 text-blue-500 dark:text-blue-400" strokeWidth={2.75} />
            )}
            <span className="flex items-center gap-2 font-semibold">
              <span className="h-2 w-2 rounded-full bg-slate-500" />
              Todas
            </span>
            <span className="text-slate-400">{allLocationsTotal.toLocaleString('pt-BR')} registros</span>
          </button>
          {safeLocations.map(location => (
            <button
              key={location.id}
              type="button"
              onClick={() => onSelect(location)}
              className={cn(
                'relative rounded-md border border-l-4 px-3 py-2 text-left text-xs transition-[background-color,border-color,color] duration-200 ease-out focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500',
                selectedLocationId === location.id
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
                  : 'border-transparent bg-white text-slate-600 hover:bg-blue-50 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-blue-950/20'
              )}
              style={{ borderLeftColor: location.color }}
            >
              {selectedLocationId === location.id && (
                <X aria-hidden className="crc-pop pointer-events-none absolute right-1.5 top-1.5 h-3.5 w-3.5 text-blue-500 dark:text-blue-400" strokeWidth={2.75} />
              )}
              <span className="flex min-w-0 items-center gap-2 font-semibold">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: location.color }} />
                <span className="truncate">{location.label}</span>
              </span>
              <span className="text-slate-400">{location.total.toLocaleString('pt-BR')} registros</span>
            </button>
          ))}
        </div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  )
}

export function DeviceOverviewPanel<T extends DeviceOverviewItem>({
  title,
  total,
  items,
  facetItems,
  attention,
  accentClassName,
  activeFilters = [],
  isLoading = false,
  onFilter,
  exportConfig,
}: DeviceOverviewPanelProps<T>) {
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const locations = buildLocationScopes(items)
  const scopedItems = filterByLocation(items, selectedLocationId)
  const isNotebookOverview = title.toLowerCase() === 'notebooks'
  const isPhoneOverview = title.toLowerCase() === 'aparelhos'
  const isExtensionOverview = title.toLowerCase() === 'ramais'
  const isMachineOverview = title.toLowerCase() === 'máquinas'
  const analyzedTotal = scopedItems.length
  const displayedTotal = selectedLocationId ? analyzedTotal : total || analyzedTotal
  const allocated = scopedItems.filter(isOccupied).length
  const allocationOnly = scopedItems.filter(isAllocated).length
  const borrowed = scopedItems.filter(isBorrowed).length
  const backupMachines = isMachineOverview ? scopedItems.filter(isBackupMachine).length : 0
  const free = Math.max(0, analyzedTotal - allocated)
  const occupancy = pct(allocated, analyzedTotal)

  // Setores e "livres" são facetas da rosca: ignoram os próprios filtros.
  const sectorBase = filterByLocation(facetSource(facetItems, items, activeFilters, ['sector', 'free', 'allocated', 'notebook-occupied']), selectedLocationId)
  const sectors = Array.from(
    sectorBase.reduce((map, item) => {
      const setor = getSetor(item)
      const current = map.get(setor) ?? { total: 0, allocated: 0 }
      current.total += 1
      if (isOccupied(item)) current.allocated += 1
      map.set(setor, current)
      return map
    }, new Map<string, { total: number; allocated: number }>())
  )
    .map(([setor, value]) => ({
      label: setor,
      setor,
      ...value,
      distribution: pct(value.total, sectorBase.length),
      occupancy: pct(value.allocated, value.total),
    }))
    .filter(sector => sector.total > 0)
    .sort((a, b) => b.total - a.total)
  // Cada setor entra com o que está OCUPADO; o que está livre vira uma fatia própria (hachurada).
  const sectorDonutItems = sectors.map(sector => ({ id: sector.setor, label: sector.setor, value: sector.allocated }))
  const sectorFreeTotal = sectors.reduce((sum, sector) => sum + (sector.total - sector.allocated), 0)
  const sectorSlots = donutSlots(sectorDonutItems)
  const activeFilterKeys = new Set(activeFilters.map(getOverviewFilterKey))
  // Pontos de atenção são facetas: clicar num deles não muda os números/% dos cards.
  const attentionBase = filterByLocation(facetSource(facetItems, items, activeFilters, isAttentionFilterKind), selectedLocationId)
  const attentionTotal = attentionBase.length
  const missingData = attentionBase.filter(
    isNotebookOverview
      ? hasMissingNotebookData
      : isPhoneOverview
        ? hasMissingPhoneData
        : isExtensionOverview
          ? hasMissingExtensionData
          : isMachineOverview
            ? hasMissingMachineData
            : () => false
  ).length
  const withChip = attentionBase.filter(item => item.chip === true).length
  const withWhatsapp = attentionBase.filter(hasWhatsapp).length
  const queueExtensions = attentionBase.filter(item => item.fila === true).length
  const cadastrados = isNotebookOverview ? 'dos notebooks cadastrados' : isPhoneOverview ? 'dos aparelhos cadastrados' : isExtensionOverview ? 'dos ramais cadastrados' : isMachineOverview ? 'das máquinas cadastradas' : 'dos cadastrados'
  const missingKind = isNotebookOverview ? 'notebook-missing-data' : isPhoneOverview ? 'phone-missing-data' : isExtensionOverview ? 'extension-missing-data' : isMachineOverview ? 'machine-missing-data' : null
  const localAttention: OverviewListItem[] = [
    ...(missingKind ? [{ label: 'Informações faltantes', value: missingData.toLocaleString('pt-BR'), detail: `${pct(missingData, attentionTotal)}% ${cadastrados}`, tone: (missingData > 0 ? 'warning' : 'success') as OverviewListItem['tone'], filter: { kind: missingKind } }] : []),
    ...(isPhoneOverview ? [{ label: 'Com chip', value: withChip.toLocaleString('pt-BR'), detail: `${pct(withChip, attentionTotal)}% ${cadastrados}`, tone: (withChip > 0 ? 'warning' : 'success') as OverviewListItem['tone'], filter: { kind: 'phone-with-chip' } }] : []),
    ...(isExtensionOverview ? [
      { label: 'Com WhatsApp', value: withWhatsapp.toLocaleString('pt-BR'), detail: `${pct(withWhatsapp, attentionTotal)}% ${cadastrados}`, tone: (withWhatsapp > 0 ? 'warning' : 'success') as OverviewListItem['tone'], filter: { kind: 'extension-with-whatsapp' } },
      { label: 'Ramais de fila', value: queueExtensions.toLocaleString('pt-BR'), detail: `${pct(queueExtensions, attentionTotal)}% ${cadastrados}`, tone: (queueExtensions > 0 ? 'warning' : 'success') as OverviewListItem['tone'], filter: { kind: 'extension-queue' } },
    ] : []),
  ]
  const serverAttention = attentionCards(attention, new Set(attentionBase.map(item => item.id)), activeFilterKeys)
  const attentionList: OverviewListItem[] = [
    ...serverAttention,
    ...localAttention,
    ...(attention && serverAttention.length === 0 ? [{ label: 'Sem inconsistências', value: '0', detail: 'nenhum conflito entre registros encontrado', tone: 'success' as const }] : []),
  ]
  function applyLocationScope(location: { id: string; label: string } | null) {
    setSelectedLocationId(location?.id ?? null)
    onFilter?.({ kind: 'location', value: location?.id, label: location ? `Unidade: ${location.label}` : 'Todas as unidades' })
  }

  const latestScopedRevision = scopedItems
    .map(getRevisionDate)
    .filter(Boolean)
    .sort((a, b) => new Date(String(b)).getTime() - new Date(String(a)).getTime())[0]

  return (
    <section className="mb-5 rounded-xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Overview geral</p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
          {exportConfig && <OverviewExportMenu config={exportConfig} />}
          <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg text-white', accentClassName)}>
            <Activity className="h-4 w-4" />
          </span>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
      {isLoading ? (
        <motion.div
          key="overview-loading"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          <OverviewLoading accentClassName={accentClassName} />
        </motion.div>
      ) : (
      <motion.div
        key="overview-content"
        className="space-y-4"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8, transition: { duration: 0.1 } }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <LocationScopeAccordion
          locations={locations}
          selectedLocationId={selectedLocationId}
          onSelect={applyLocationScope}
        />
        <div className={cn('grid grid-cols-2 gap-2', (isNotebookOverview || isMachineOverview) ? 'md:grid-cols-3 xl:grid-cols-6' : 'md:grid-cols-5')}>
          <Metric icon={<Layers3 className="h-3.5 w-3.5" />} label="Cadastrados" value={displayedTotal.toLocaleString('pt-BR')} filter={{ kind: 'all' }} onFilter={onFilter} />
          {isNotebookOverview ? (
            <>
              <Metric icon={<Activity className="h-3.5 w-3.5" />} label="Ocupados" value={allocated.toLocaleString('pt-BR')} tone="danger" filter={{ kind: 'notebook-occupied' }} isSelected={activeFilterKeys.has(getOverviewFilterKey({ kind: 'notebook-occupied' }))} onFilter={onFilter} />
              <Metric icon={<Users className="h-3.5 w-3.5" />} label="Alocados" value={allocationOnly.toLocaleString('pt-BR')} tone="warning" filter={{ kind: 'allocated' }} isSelected={activeFilterKeys.has(getOverviewFilterKey({ kind: 'allocated' }))} onFilter={onFilter} />
              <Metric icon={<CalendarClock className="h-3.5 w-3.5" />} label="Emprestados" value={borrowed.toLocaleString('pt-BR')} tone="warning" filter={{ kind: 'notebook-borrowed' }} isSelected={activeFilterKeys.has(getOverviewFilterKey({ kind: 'notebook-borrowed' }))} onFilter={onFilter} />
              <Metric icon={<CheckCircle2 className="h-3.5 w-3.5" />} label="Livres" value={free.toLocaleString('pt-BR')} tone="success" filter={{ kind: 'free' }} isSelected={activeFilterKeys.has(getOverviewFilterKey({ kind: 'free' }))} onFilter={onFilter} />
              <Metric
                icon={<CalendarClock className="h-3.5 w-3.5" />}
                label="Última revisão"
                value={latestScopedRevision ? formatDate(String(latestScopedRevision)) : '—'}
              />
            </>
          ) : (
            <>
              <Metric icon={<Activity className="h-3.5 w-3.5" />} label="Ocupados" value={allocated.toLocaleString('pt-BR')} tone="danger" filter={{ kind: 'allocated' }} isSelected={activeFilterKeys.has(getOverviewFilterKey({ kind: 'allocated' }))} onFilter={onFilter} />
              <Metric icon={<CheckCircle2 className="h-3.5 w-3.5" />} label="Livres" value={free.toLocaleString('pt-BR')} tone="success" filter={{ kind: 'free' }} isSelected={activeFilterKeys.has(getOverviewFilterKey({ kind: 'free' }))} onFilter={onFilter} />
              <Metric icon={<Users className="h-3.5 w-3.5" />} label="Ocupação" value={`${occupancy}%`} tone={occupancy >= 90 ? 'danger' : occupancy >= 50 ? 'warning' : 'success'} />
              {isMachineOverview && (
                <Metric icon={<HardDrive className="h-3.5 w-3.5" />} label="Backups" value={backupMachines.toLocaleString('pt-BR')} filter={{ kind: 'machine-backup' }} isSelected={activeFilterKeys.has(getOverviewFilterKey({ kind: 'machine-backup' }))} onFilter={onFilter} />
              )}
              <Metric
                icon={<CalendarClock className="h-3.5 w-3.5" />}
                label="Última revisão"
                value={latestScopedRevision ? formatDate(String(latestScopedRevision)) : '—'}
              />
            </>
          )}
        </div>

        {/* Sem rosca: a lista já mostra cada setor; a barra é a ocupação do setor. */}
        <div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <SectionTitle icon={<MapPin className="h-3.5 w-3.5" />} label="Ocupação por setor" />
            {sectors.length > 0 ? (
              <div className="mt-3 grid items-center gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
              <DonutChart
                items={sectorDonutItems}
                totalLabel={title.toLowerCase()}
                selectedIds={sectors.filter(sector => activeFilterKeys.has(getOverviewFilterKey({ kind: 'sector', value: sector.setor }))).map(sector => sector.setor)}
                onSelect={setor => onFilter?.({ kind: 'sector', value: setor, label: setor })}
                free={{
                  value: sectorFreeTotal,
                  label: 'Livres',
                  selected: activeFilterKeys.has(getOverviewFilterKey({ kind: 'free' })),
                  onSelect: () => onFilter?.({ kind: 'free' }),
                }}
              />
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {sectors.map(sector => (
                  <OverviewListCard
                    key={sector.setor}
                    onFilter={onFilter}
                    isSelected={activeFilterKeys.has(getOverviewFilterKey({ kind: 'sector', value: sector.setor }))}
                    item={{
                      label: sector.setor,
                      value: `${sector.occupancy}%`,
                      detail: `${sector.allocated}/${sector.total} ocupados · ${sector.distribution}% do total`,
                      meter: sector.occupancy,
                      meterClassName: sectorSlots.get(sector.setor)?.bg,
                      filter: { kind: 'sector', value: sector.setor },
                    }}
                  />
                ))}
              </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400">Sem dados para compor setores.</p>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
          <SectionTitle icon={<ShieldAlert className="h-3.5 w-3.5" />} label="Pontos de atenção" />
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {attentionList.map(item => (
              <OverviewListCard
                key={item.label}
                onFilter={onFilter}
                isSelected={item.filter ? activeFilterKeys.has(getOverviewFilterKey(item.filter)) : false}
                item={item}
              />
            ))}
          </div>
        </div>
      </motion.div>
      )}
      </AnimatePresence>
    </section>
  )
}

export function ImpressoraOverviewPanel({
  total,
  items,
  facetItems,
  attention: attentionPoints,
  activeFilters = [],
  isLoading = false,
  onFilter,
  exportConfig,
}: ImpressoraOverviewPanelProps) {
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const locations = buildLocationScopes(items)
  const scopedItems = filterByLocation(items, selectedLocationId)
  // Pontos de atenção não mudam de número/% quando um deles é clicado.
  const attentionBase = filterByLocation(facetSource(facetItems, items, activeFilters, isAttentionFilterKind), selectedLocationId)
  const active = scopedItems.filter(item => item.status !== false).length
  const inactive = scopedItems.filter(item => item.status === false).length
  const stale = attentionBase.filter(item => {
    const days = daysSince(item.revisao)
    return days === null || days > 90
  }).length
  const missingData = attentionBase.filter(item =>
    [item.nome_host, item.fabricante, item.modelo, item.numero_serie, item.endereco_ip].some(missing)
  ).length
  const attention = scopedItems.filter(item => {
    const days = daysSince(item.revisao)
    const hasMissingData = [item.nome_host, item.fabricante, item.modelo, item.numero_serie, item.endereco_ip].some(missing)
    return item.status === false || days === null || days > 90 || hasMissingData
  }).length
  const sectorBase = filterByLocation(facetSource(facetItems, items, activeFilters, ['printer-sector']), selectedLocationId)
  const sectors = groupByLabel(
    sectorBase,
    item => item.setor_id && item.setor_nome ? item.setor_nome : 'Sem setor registrado',
    sectorBase.length
  )
  const noRevision = attentionBase.filter(item => !item.revisao).length
  const noIp = attentionBase.filter(item => missing(item.endereco_ip)).length
  const noSector = attentionBase.filter(item => !item.setor_id || !item.setor_nome).length
  const noIdentity = attentionBase.filter(item => missing(item.nome_host) || missing(item.numero_serie)).length
  const displayedTotal = selectedLocationId ? scopedItems.length : total || scopedItems.length
  function applyLocationScope(location: { id: string; label: string } | null) {
    setSelectedLocationId(location?.id ?? null)
    onFilter?.({ kind: 'location', value: location?.id, label: location ? `Unidade: ${location.label}` : 'Todas as unidades' })
  }

  return (
    <OverviewShell
      title="Impressoras"
      accentClassName="bg-cyan-500"
      icon={<Activity className="h-4 w-4" />}
      beforeContent={
        <LocationScopeAccordion
          locations={locations}
          selectedLocationId={selectedLocationId}
          onSelect={applyLocationScope}
        />
      }
      metrics={[
        { icon: <Layers3 className="h-3.5 w-3.5" />, label: 'Cadastradas', value: displayedTotal.toLocaleString('pt-BR'), filter: { kind: 'all' } },
        { icon: <CheckCircle2 className="h-3.5 w-3.5" />, label: 'Ativas', value: active.toLocaleString('pt-BR'), tone: 'success', filter: { kind: 'printer-status', value: 'true' } },
        { icon: <AlertTriangle className="h-3.5 w-3.5" />, label: 'Inativas', value: inactive.toLocaleString('pt-BR'), tone: inactive > 0 ? 'danger' : 'success', filter: { kind: 'printer-status', value: 'false' } },
        { icon: <CalendarClock className="h-3.5 w-3.5" />, label: 'Revisao 3 meses', value: stale.toLocaleString('pt-BR'), tone: stale > 0 ? 'warning' : 'success', filter: { kind: 'printer-stale' } },
        { icon: <ShieldAlert className="h-3.5 w-3.5" />, label: 'Atencao', value: attention.toLocaleString('pt-BR'), tone: attention > 0 ? 'danger' : 'success', filter: { kind: 'printer-attention' } },
      ]}
      listSections={[
        {
          title: 'Impressoras por setor',
          icon: <MapPin className="h-3.5 w-3.5" />,
          donutLabel: 'impressoras',
          items: withRankedMeter(sectors).map(item => ({
            ...item,
            detail: `${item.distribution}% das impressoras`,
            filter: { kind: 'printer-sector', value: item.label },
          })),
          emptyMessage: 'Sem dados para compor setores.',
        },
        {
          title: 'Pontos de atenção',
          icon: <ShieldAlert className="h-3.5 w-3.5" />,
          items: [
            { label: 'Sem revisao em 3 meses', value: String(stale), detail: 'inclui sem data de revisao', tone: stale > 0 ? 'warning' : 'success', filter: { kind: 'printer-stale' } },
            { label: 'Sem revisao registrada', value: String(noRevision), detail: 'campo de revisao vazio', tone: noRevision > 0 ? 'warning' : 'success', filter: { kind: 'printer-no-revision' } },
            { label: 'Dados faltantes', value: String(missingData), detail: 'campos essenciais incompletos', tone: missingData > 0 ? 'warning' : 'success', filter: { kind: 'printer-missing-data' } },
            { label: 'Sem IP', value: String(noIp), detail: 'endereco de rede ausente', tone: noIp > 0 ? 'warning' : 'success', filter: { kind: 'printer-no-ip' } },
            { label: 'Sem setor registrado', value: String(noSector), detail: 'setor ausente no cadastro', tone: noSector > 0 ? 'warning' : 'success', filter: { kind: 'printer-no-sector' } },
            { label: 'Sem identificacao', value: String(noIdentity), detail: 'host ou serie ausentes', tone: noIdentity > 0 ? 'warning' : 'success', filter: { kind: 'printer-no-identity' } },
            ...attentionCards(attentionPoints, new Set(attentionBase.map(item => item.id)), new Set(activeFilters.map(getOverviewFilterKey))),
            { label: 'Inativas', value: String(inactive), detail: `${pct(inactive, scopedItems.length)}% do parque`, tone: inactive > 0 ? 'danger' : 'success', filter: { kind: 'printer-status', value: 'false' } },
          ],
          emptyMessage: 'Nenhum ponto de atenção encontrado.',
        },
      ]}
      activeFilters={activeFilters}
      onFilter={onFilter}
      exportConfig={exportConfig}
      isLoading={isLoading}
    />
  )
}

export function RackOverviewPanel({ total, items, facetItems, activeFilters = [], isLoading = false, onFilter, exportConfig }: RackOverviewPanelProps) {
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const locationScopes = buildLocationScopes(items)
  const scopedItems = filterByLocation(items, selectedLocationId)
  const attentionBase = filterByLocation(facetSource(facetItems, items, activeFilters, isAttentionFilterKind), selectedLocationId)
  const totalPorts = scopedItems.reduce((sum, item) => sum + (item.quantidade_portas ?? 0), 0)
  const usedPorts = scopedItems.reduce((sum, item) => sum + (item.portas_em_uso ?? 0), 0)
  const displayedTotal = selectedLocationId ? scopedItems.length : total || scopedItems.length
  const occupancy = pct(usedPorts, totalPorts)
  const critical = attentionBase.filter(item => {
    if (!item.quantidade_portas || item.portas_em_uso === null || item.portas_em_uso === undefined) return true
    return pct(item.portas_em_uso, item.quantidade_portas) >= 85
  })
  const locationBase = filterByLocation(facetSource(facetItems, items, activeFilters, ['rack-location']), selectedLocationId)
  const locations = groupByLabel(locationBase, item => item.localizacao || 'Sem localizacao', locationBase.length)
  const missingPorts = attentionBase.filter(item => !item.quantidade_portas).length
  const missingUsedPorts = attentionBase.filter(item => item.portas_em_uso === null || item.portas_em_uso === undefined).length
  const criticalList = critical
    .map(item => {
      const rackOccupancy = pct(item.portas_em_uso ?? 0, item.quantidade_portas ?? 0)
      return {
        label: item.nome_switch || item.localizacao || 'Rack sem nome',
        value: item.quantidade_portas ? `${rackOccupancy}%` : '—',
        detail: item.quantidade_portas
          ? `${item.portas_em_uso ?? 0}/${item.quantidade_portas} portas em uso`
          : 'ocupacao sem base completa',
        tone: rackOccupancy >= 95 || !item.quantidade_portas ? 'danger' as const : 'warning' as const,
        filter: { kind: 'rack-id', value: item.id },
      }
    })
    .sort((a, b) => Number.parseInt(b.value) - Number.parseInt(a.value))
    .slice(0, 6)
  function applyLocationScope(location: { id: string; label: string } | null) {
    setSelectedLocationId(location?.id ?? null)
    onFilter?.({ kind: 'location', value: location?.id, label: location ? `Unidade: ${location.label}` : 'Todas as unidades' })
  }

  return (
    <OverviewShell
      title="Racks"
      accentClassName="bg-violet-500"
      icon={<Activity className="h-4 w-4" />}
      beforeContent={
        <LocationScopeAccordion
          locations={locationScopes}
          selectedLocationId={selectedLocationId}
          onSelect={applyLocationScope}
        />
      }
      metrics={[
        { icon: <Layers3 className="h-3.5 w-3.5" />, label: 'Cadastrados', value: displayedTotal.toLocaleString('pt-BR'), filter: { kind: 'all' } },
        { icon: <Activity className="h-3.5 w-3.5" />, label: 'Portas em uso', value: usedPorts.toLocaleString('pt-BR'), tone: occupancy >= 85 ? 'danger' : 'default' },
        { icon: <CheckCircle2 className="h-3.5 w-3.5" />, label: 'Portas livres', value: Math.max(0, totalPorts - usedPorts).toLocaleString('pt-BR'), tone: 'success' },
        { icon: <Users className="h-3.5 w-3.5" />, label: 'Ocupacao', value: `${occupancy}%`, tone: occupancy >= 85 ? 'danger' : occupancy >= 65 ? 'warning' : 'success' },
        { icon: <ShieldAlert className="h-3.5 w-3.5" />, label: 'Criticos', value: critical.length.toLocaleString('pt-BR'), tone: critical.length > 0 ? 'danger' : 'success' },
      ]}
      listSections={[
        {
          title: 'Racks por setor',
          icon: <MapPin className="h-3.5 w-3.5" />,
          donutLabel: 'racks',
          items: withRankedMeter(locations).map(item => ({ ...item, detail: `${item.distribution}% dos racks`, filter: { kind: 'rack-location', value: item.label } })),
          emptyMessage: 'Sem dados para compor setores.',
        },
        {
          title: 'Pontos de atenção',
          icon: <ShieldAlert className="h-3.5 w-3.5" />,
          items: [
            { label: 'Ocupacao critica', value: String(critical.length), detail: 'racks acima de 85% ou sem base', tone: critical.length > 0 ? 'danger' : 'success', filter: { kind: 'rack-critical' } },
            { label: 'Sem total de portas', value: String(missingPorts), detail: 'capacidade nao informada', tone: missingPorts > 0 ? 'warning' : 'success', filter: { kind: 'rack-missing-ports' } },
            { label: 'Sem uso informado', value: String(missingUsedPorts), detail: 'portas em uso ausentes', tone: missingUsedPorts > 0 ? 'warning' : 'success', filter: { kind: 'rack-missing-used' } },
            ...criticalList,
          ],
          emptyMessage: 'Nenhum rack proximo da ocupacao maxima.',
        },
      ]}
      activeFilters={activeFilters}
      onFilter={onFilter}
      exportConfig={exportConfig}
      isLoading={isLoading}
    />
  )
}

export function ColaboradorOverviewPanel({
  total,
  items,
  facetItems,
  attention,
  metricTotal = total,
  metricItems = items,
  activeFilters = [],
  isLoading = false,
  onFilter,
  exportConfig,
}: ColaboradorOverviewPanelProps) {
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const locations = buildLocationScopes(items)
  const scopedItems = filterByLocation(items, selectedLocationId)
  const scopedMetricItems = filterByLocation(metricItems, selectedLocationId)
  const activeItems = scopedItems.filter(item => item.status === 'Ativo')
  const metricActiveItems = scopedMetricItems.filter(item => item.status === 'Ativo')
  const active = metricActiveItems.length
  // Colaborador inativo nao entra na composicao por setor: o setor dele e
  // limpo na inativacao, e conta-lo aqui inflaria setores que ja nao tem gente.
  const sectorActiveItems = filterByLocation(facetSource(facetItems, items, activeFilters, ['collaborator-sector']), selectedLocationId)
    .filter(item => item.status === 'Ativo')
  const sectors = groupByLabel(sectorActiveItems, item => item.setor_nome ?? 'Sem setor', sectorActiveItems.length)
  const metricSectors = groupByLabel(metricActiveItems, item => item.setor_nome ?? 'Sem setor', metricActiveItems.length)
  const withoutMachine = activeItems.filter(item => !item.alocacoes_maquinas_ativas).length
  const withoutNotebook = activeItems.filter(item => !item.alocacoes_notebooks_ativas).length
  const withoutPhone = activeItems.filter(item => !item.alocacoes_aparelhos_ativas).length
  const withoutExtension = activeItems.filter(item => !item.alocacoes_ramais_ativas).length
  const metricWithoutAny = metricActiveItems.filter(item =>
    !item.alocacoes_maquinas_ativas &&
    !item.alocacoes_notebooks_ativas &&
    !item.alocacoes_aparelhos_ativas &&
    !item.alocacoes_ramais_ativas
  ).length
  const displayedMetricTotal = selectedLocationId ? scopedMetricItems.length : metricTotal || scopedMetricItems.length
  function applyLocationScope(location: { id: string; label: string } | null) {
    setSelectedLocationId(location?.id ?? null)
    onFilter?.({ kind: 'location', value: location?.id, label: location ? `Unidade: ${location.label}` : 'Todas as unidades' })
  }

  return (
    <OverviewShell
      title="Colaboradores"
      accentClassName="bg-emerald-500"
      icon={<Users className="h-4 w-4" />}
      beforeContent={
        <LocationScopeAccordion
          locations={locations}
          selectedLocationId={selectedLocationId}
          onSelect={applyLocationScope}
        />
      }
      metrics={[
        { icon: <Users className="h-3.5 w-3.5" />, label: 'Em registro', value: displayedMetricTotal.toLocaleString('pt-BR'), filter: { kind: 'all' } },
        { icon: <CheckCircle2 className="h-3.5 w-3.5" />, label: 'Ativos', value: active.toLocaleString('pt-BR'), tone: 'success', filter: { kind: 'collaborator-status', value: 'Ativo' } },
        { icon: <MapPin className="h-3.5 w-3.5" />, label: 'Setores', value: metricSectors.length.toLocaleString('pt-BR') },
        { icon: <AlertTriangle className="h-3.5 w-3.5" />, label: 'Sem alocacao', value: metricWithoutAny.toLocaleString('pt-BR'), tone: metricWithoutAny > 0 ? 'warning' : 'success', filter: { kind: 'collaborator-without-any' } },
        { icon: <Activity className="h-3.5 w-3.5" />, label: 'Cobertura', value: `${pct(active - metricWithoutAny, active)}%`, tone: metricWithoutAny > 0 ? 'warning' : 'success' },
      ]}
      listSections={[
        {
          title: 'Colaboradores por setor',
          icon: <MapPin className="h-3.5 w-3.5" />,
          donutLabel: 'colaboradores ativos',
          items: withRankedMeter(sectors).map(item => ({ ...item, detail: `${item.distribution}% dos colaboradores ativos`, filter: { kind: 'collaborator-sector', value: item.label } })),
          emptyMessage: 'Sem dados para compor setores.',
        },
        {
          title: 'Ausencias por tipo',
          icon: <Activity className="h-3.5 w-3.5" />,
          items: [
            { label: 'Sem maquina', value: String(withoutMachine), detail: `${pct(withoutMachine, activeItems.length)}% dos colaboradores ativos`, tone: withoutMachine > 0 ? 'warning' : 'success', filter: { kind: 'collaborator-without-machine' } },
            { label: 'Sem notebook', value: String(withoutNotebook), detail: `${pct(withoutNotebook, activeItems.length)}% dos colaboradores ativos`, tone: withoutNotebook > 0 ? 'warning' : 'success', filter: { kind: 'collaborator-without-notebook' } },
            { label: 'Sem telefone', value: String(withoutPhone), detail: `${pct(withoutPhone, activeItems.length)}% dos colaboradores ativos`, tone: withoutPhone > 0 ? 'warning' : 'success', filter: { kind: 'collaborator-without-phone' } },
            { label: 'Sem ramal', value: String(withoutExtension), detail: `${pct(withoutExtension, activeItems.length)}% dos colaboradores ativos`, tone: withoutExtension > 0 ? 'warning' : 'success', filter: { kind: 'collaborator-without-extension' } },
          ],
          emptyMessage: 'Sem ausencias por tipo.',
        },
        {
          title: 'Pontos de atenção',
          icon: <ShieldAlert className="h-3.5 w-3.5" />,
          items: attentionCards(attention, new Set(scopedItems.map(item => item.id)), new Set(activeFilters.map(getOverviewFilterKey))),
          emptyMessage: 'Nenhuma inconsistência encontrada.',
        },
      ]}
      activeFilters={activeFilters}
      onFilter={onFilter}
      exportConfig={exportConfig}
      isLoading={isLoading}
    />
  )
}

export function notifyOverviewFilter(..._args: [ActiveOverviewFilterState[]]) {
  // Sem notificação: o próprio overview já mostra o que está selecionado.
  void _args
}

export function AuditOverviewPanel({ total, items, activeFilters, isLoading = false, onFilter, exportConfig }: AuditOverviewPanelProps) {
  const scopedItems = items
  const analyzedTotal = scopedItems.length
  const displayedTotal = total || analyzedTotal
  const edits = scopedItems.filter(item => item.acao === 'UPDATE' || item.acao === 'EDITAR_ALOCACAO')
  const deletes = scopedItems.filter(item => item.acao === 'DELETE')
  const forumItems = scopedItems.filter(item => item.tabela.startsWith('forum_'))
  const requestItems = scopedItems.filter(item => item.tabela === 'solicitacoes_inventario')
  const inventoryItems = scopedItems.filter(item => !item.tabela.startsWith('forum_') && item.tabela !== 'solicitacoes_inventario')
  const latest = latestDate(edits.map(item => item.created_at)) ?? latestDate(scopedItems.map(item => item.created_at))
  const users = groupAuditUsers(edits, edits.length)
  const inventoryActions = groupByLabel(inventoryItems, item => ACAO_LABELS[item.acao] || item.acao || 'Sem acao', inventoryItems.length)
  const forumActions = groupByLabel(forumItems, item => ACAO_LABELS[item.acao] || item.acao || 'Sem acao', forumItems.length)
  const requestActions = groupByLabel(requestItems, item => ACAO_LABELS[item.acao] || item.acao || 'Sem acao', requestItems.length)
  const latestLabel = latest ? formatDate(String(latest)) : '—'

  return (
    <OverviewShell
      title="Auditoria"
      accentClassName="bg-amber-500"
      icon={<ShieldAlert className="h-4 w-4" />}
      metrics={[
        { icon: <Layers3 className="h-3.5 w-3.5" />, label: 'Registros', value: displayedTotal.toLocaleString('pt-BR'), filter: { kind: 'all' } },
        { icon: <Activity className="h-3.5 w-3.5" />, label: 'Edicoes', value: edits.length.toLocaleString('pt-BR'), tone: 'warning', filter: { kind: 'audit-edits' } },
        { icon: <Activity className="h-3.5 w-3.5" />, label: 'Inventário', value: inventoryItems.length.toLocaleString('pt-BR'), tone: 'default', filter: { kind: 'audit-inventory', value: 'inventory', label: 'Inventário' } },
        { icon: <MessageSquare className="h-3.5 w-3.5" />, label: 'Fórum', value: forumItems.length.toLocaleString('pt-BR'), tone: 'default', filter: { kind: 'audit-forum', value: 'forum', label: 'Fórum' } },
        { icon: <GitPullRequest className="h-3.5 w-3.5" />, label: 'Pedidos', value: requestItems.length.toLocaleString('pt-BR'), tone: 'default', filter: { kind: 'audit-inventory-requests', value: 'solicitacoes_inventario', label: 'Pedidos de inventário' } },
        { icon: <Users className="h-3.5 w-3.5" />, label: 'Responsaveis', value: users.length.toLocaleString('pt-BR') },
        { icon: <CalendarClock className="h-3.5 w-3.5" />, label: 'Ultima edicao', value: latestLabel },
        { icon: <ShieldAlert className="h-3.5 w-3.5" />, label: 'Exclusoes', value: deletes.length.toLocaleString('pt-BR'), tone: deletes.length > 0 ? 'danger' : 'success', filter: { kind: 'audit-action', value: 'DELETE' } },
      ]}
      listSections={[
        {
          title: 'Edicoes por responsavel',
          icon: <Users className="h-3.5 w-3.5" />,
          items: users.map(item => ({
            ...item,
            detail: `${item.detail} · edicoes`,
            filter: { kind: 'audit-user', value: item.filterValue, label: `Responsavel: ${item.label}`, color: item.color },
          })),
          emptyMessage: 'Sem edicoes por responsavel.',
        },
        {
          title: 'Acoes inventario',
          icon: <Activity className="h-3.5 w-3.5" />,
          items: inventoryActions.map(item => ({
            ...item,
            detail: `${item.detail} · ocorrencias`,
            filter: { kind: 'audit-inventory-action-label', value: item.label, label: `Inventário: ${item.label}` },
          })),
          emptyMessage: 'Sem ações do inventário registradas.',
          layout: 'half',
        },
        {
          title: 'Acoes forum',
          icon: <MessageSquare className="h-3.5 w-3.5" />,
          items: forumActions.map(item => ({
            ...item,
            detail: `${item.detail} · ocorrencias`,
            filter: { kind: 'audit-forum-action-label', value: item.label, label: `Fórum: ${item.label}`, color: item.color },
          })),
          emptyMessage: 'Sem ações do fórum registradas.',
          layout: 'half',
        },
        {
          title: 'Pedidos inventario',
          icon: <GitPullRequest className="h-3.5 w-3.5" />,
          items: requestActions.map(item => ({
            ...item,
            detail: `${item.detail} · pedidos`,
            filter: { kind: 'audit-inventory-request-action-label', value: item.label, label: `Pedidos: ${item.label}`, color: item.color },
          })),
          emptyMessage: 'Sem pedidos de inventário registrados.',
          layout: 'half',
        },
        {
          title: 'Pontos de cuidado',
          icon: <ShieldAlert className="h-3.5 w-3.5" />,
          items: [
            { label: 'Exclusoes registradas', value: String(deletes.length), detail: `${pct(deletes.length, analyzedTotal)}% dos registros`, tone: deletes.length > 0 ? 'danger' : 'success', filter: { kind: 'audit-action', value: 'DELETE' } },
          ],
          emptyMessage: 'Sem pontos de cuidado.',
          layout: 'half',
        },
      ]}
      onFilter={onFilter}
      activeFilters={activeFilters}
      exportConfig={exportConfig}
      isLoading={isLoading}
    />
  )
}

function OverviewLoading({ accentClassName }: { accentClassName: string }) {
  return (
    <div className="space-y-4" aria-label="Carregando overview">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <div className="mb-3 flex items-center gap-2">
              <span className={cn('h-3.5 w-3.5 rounded-full animate-pulse', accentClassName)} />
              <div className="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="h-6 w-14 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="mb-4 h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="flex h-44 items-center justify-center">
            <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-slate-200 border-t-blue-500 dark:border-slate-800 dark:border-t-blue-400 animate-spin" />
          </div>
        </div>

        <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="mb-4 h-3 w-36 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="rounded-md bg-white px-3 py-2 dark:bg-slate-900">
                <div className="mb-2 flex items-center gap-2">
                  <span className={cn('h-2.5 w-2.5 rounded-full animate-pulse', accentClassName)} />
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="h-3 w-36 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function SectionTitle({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
      {icon}
      <span>{label}</span>
    </div>
  )
}

function Metric({
  icon,
  label,
  value,
  tone = 'default',
  filter,
  isSelected = false,
  onFilter,
}: {
  icon: ReactNode
  label: string
  value: string
  tone?: 'default' | 'success' | 'warning' | 'danger'
  filter?: OverviewFilter
  isSelected?: boolean
  onFilter?: (filter: OverviewFilter) => void
}) {
  const toneClassName = {
    default: 'text-slate-700 dark:text-slate-200',
    success: 'text-emerald-600 dark:text-emerald-300',
    warning: 'text-amber-600 dark:text-amber-300',
    danger: 'text-red-600 dark:text-red-300',
  }[tone]

  const Component = filter && onFilter ? 'button' : 'div'
  const selectionColor = getFilterColor({ color: filter?.color, tone })

  return (
    <Component
      type={Component === 'button' ? 'button' : undefined}
      onClick={filter && onFilter ? () => onFilter({ ...filter, label, tone }) : undefined}
      className={cn(
        'relative w-full rounded-lg border bg-slate-50 p-3 text-left ring-2 ring-transparent transition-[box-shadow,border-color,background-color] duration-200 ease-out dark:bg-slate-950/40',
        isSelected ? 'border-transparent' : 'border-slate-100 dark:border-slate-800',
        filter && onFilter && 'hover:border-blue-300 hover:bg-blue-50/50 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:hover:border-blue-700 dark:hover:bg-blue-950/20'
      )}
      style={isSelected ? { '--tw-ring-color': selectionColor } as CSSProperties : undefined}
    >
      {isSelected && (
        <X aria-hidden className="crc-pop pointer-events-none absolute right-1.5 top-1.5 h-3.5 w-3.5" style={{ color: selectionColor }} strokeWidth={2.75} />
      )}
      <div className="mb-2 flex items-center gap-1.5 text-slate-400">
        {icon}
        <span className="text-[10px] font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <p className={cn('text-lg font-bold tabular-nums', toneClassName)}>{value}</p>
    </Component>
  )
}

function OverviewListCard({
  item,
  isSelected = false,
  onFilter,
}: {
  item: OverviewListItem
  isSelected?: boolean
  onFilter?: (filter: OverviewFilter) => void
}) {
  const toneClassName = {
    default: 'text-slate-400',
    success: 'text-emerald-600 dark:text-emerald-300',
    warning: 'text-amber-600 dark:text-amber-300',
    danger: 'text-red-600 dark:text-red-300',
  }[item.tone ?? 'default']

  const Component = item.filter && onFilter ? 'button' : 'div'
  const hasMeter = item.meter !== undefined
  const selectionColor = getFilterColor({ color: hasMeter ? undefined : item.color, tone: item.tone })

  return (
    <Component
      type={Component === 'button' ? 'button' : undefined}
      onClick={item.filter && onFilter
        ? () => onFilter({
            ...(item.filter as OverviewFilter),
            label: item.label,
            color: item.color,
            tone: item.tone,
          })
        : undefined}
      className={cn(
        'relative w-full rounded-md border border-transparent bg-white px-3 py-2 text-left ring-2 ring-transparent transition-[box-shadow,background-color] duration-200 ease-out dark:bg-slate-900',
        item.filter && onFilter && 'hover:bg-blue-50 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:hover:bg-blue-950/20'
      )}
      style={isSelected ? { '--tw-ring-color': selectionColor } as CSSProperties : undefined}
    >
      {isSelected && (
        <X aria-hidden className="crc-pop pointer-events-none absolute right-1.5 top-1.5 h-3.5 w-3.5" style={{ color: selectionColor }} strokeWidth={2.75} />
      )}
      <div className={cn('mb-1 flex items-start justify-between gap-2', isSelected && 'pr-5')}>
        <span className="flex min-w-0 items-start gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          {!hasMeter && (
            <span
              className={cn('mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full', item.color ? '' : 'bg-slate-300 dark:bg-slate-700')}
              style={item.color ? { backgroundColor: item.color } : undefined}
            />
          )}
          <span className="min-w-0 break-words">{item.label}</span>
        </span>
        <span className={cn('shrink-0 text-xs font-semibold tabular-nums', toneClassName)}>{item.value}</span>
      </div>
      {item.detail && <p className="text-[11px] text-slate-400">{item.detail}</p>}
      {hasMeter && (
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800">
          <span
            className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', item.meterClassName ?? 'bg-blue-500')}
            style={{ width: `${Math.max(0, Math.min(100, item.meter ?? 0))}%` }}
          />
        </span>
      )}
    </Component>
  )
}

export function OverviewFilterToastDescription({
  label,
  filter,
}: {
  label: string
  filter: OverviewFilter
}) {
  const toneClassName = {
    default: 'bg-slate-400',
    success: 'bg-emerald-400',
    warning: 'bg-amber-400',
    danger: 'bg-red-400',
  }[filter.tone ?? 'default']

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={cn('h-2.5 w-2.5 rounded-full', filter.color ? '' : toneClassName)}
        style={filter.color ? { backgroundColor: filter.color } : undefined}
      />
      <span>{label}</span>
    </span>
  )
}
