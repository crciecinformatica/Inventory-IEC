'use client'

import { useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { cn } from '@/lib/utils'

// Ordem categórica fixa (dataviz: paleta de referência, validada para fatias vizinhas,
// um passo próprio no claro e no escuro). Passou de 6 fatias, o resto vira "Outros".
const SLOTS = [
  { fill: 'fill-[#257de0] dark:fill-[#338ced]', bg: 'bg-[#257de0] dark:bg-[#338ced]' },
  { fill: 'fill-[#f47230] dark:fill-[#e76624]', bg: 'bg-[#f47230] dark:bg-[#e76624]' },
  { fill: 'fill-[#00b894] dark:fill-[#00a888]', bg: 'bg-[#00b894] dark:bg-[#00a888]' },
  { fill: 'fill-[#f2a600] dark:fill-[#d28e05]', bg: 'bg-[#f2a600] dark:bg-[#d28e05]' },
  { fill: 'fill-[#ee7fac] dark:fill-[#e24d8b]', bg: 'bg-[#ee7fac] dark:bg-[#e24d8b]' },
  { fill: 'fill-[#008a17] dark:fill-[#0aac23]', bg: 'bg-[#008a17] dark:bg-[#0aac23]' },
] as const
const OTHER = { fill: 'fill-slate-300 dark:fill-slate-600', bg: 'bg-slate-300 dark:bg-slate-600' } as const
const OTHER_ID = '__outros__'
const FREE_ID = '__livres__'
// Fatia "livres": hachurada (textura, não uma cor de série), para ler como espaço vazio
// e não competir com as cores dos setores.
const FREE = { fill: '', bg: 'bg-[repeating-linear-gradient(135deg,#94a3b8_0_2px,transparent_2px_5px)]' } as const

export type DonutSlot = { fill: string; bg: string }

export interface DonutItem {
  id: string
  label: string
  value: number
  /** Cor fixa (hex) quando a cor carrega significado (ex.: exclusão = vermelho); sem ela vale a ordem da paleta. */
  color?: string
}

function ranked(items: DonutItem[]) {
  return items
    .filter(item => item.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'pt-BR'))
}

/** Cor de cada item, igual à da fatia: as listas ao lado usam para casar linha e fatia. */
export function donutSlots(items: DonutItem[]): Map<string, DonutSlot> {
  const map = new Map<string, DonutSlot>()
  ranked(items).forEach((item, index) => map.set(item.id, SLOTS[index] ?? OTHER))
  items.forEach(item => { if (!map.has(item.id)) map.set(item.id, OTHER) })
  return map
}

function pct(value: number, total: number) {
  return total > 0 ? Math.round((value / total) * 100) : 0
}

type Slice = DonutItem & { slot: DonutSlot; members?: string[]; free?: boolean }

function buildSlices(items: DonutItem[], free?: { value: number; label?: string }) {
  const sorted = ranked(items)
  // Sobrou só 1 item além das cores? Ele aparece com o próprio nome (cor neutra) em vez de virar "Outros (1)".
  const cabe = sorted.length <= SLOTS.length + 1
  const top = cabe ? sorted : sorted.slice(0, SLOTS.length)
  const rest = cabe ? [] : sorted.slice(SLOTS.length)
  const slices: Slice[] = [
    ...top.map((item, index) => ({ ...item, slot: item.color ? { fill: '', bg: '' } : (SLOTS[index] ?? OTHER) })),
    ...(rest.length > 0
      ? [{
          id: OTHER_ID,
          label: `Outros (${rest.length})`,
          value: rest.reduce((sum, item) => sum + item.value, 0),
          slot: OTHER,
          members: rest.map(item => item.id),
        }]
      : []),
    ...(free && free.value > 0
      ? [{ id: FREE_ID, label: free.label ?? 'Livres', value: free.value, slot: FREE, free: true }]
      : []),
  ]
  return { sorted, slices }
}

/** Cor/textura da fatia de livres, para a legenda ao lado. */
export const DONUT_FREE_SLOT: DonutSlot = FREE

export function DonutChart({
  items,
  totalLabel,
  selectedIds = [],
  onSelect,
  free,
  className,
}: {
  items: DonutItem[]
  /** Legenda do centro, ex.: "colaboradores". O centro mostra o total, nunca a contagem de fatias. */
  totalLabel: string
  selectedIds?: string[]
  onSelect?: (id: string) => void
  /** Fatia própria para o que está livre/desocupado (ex.: máquinas sem colaborador). */
  free?: {
    value: number
    label?: string
    selected?: boolean
    onSelect?: () => void
    /**
     * Livres + fatias selecionadas é interseção (livres DENTRO desses grupos), não
     * soma. Recebe os ids selecionados e devolve quantos livres há neles.
     */
    freeWithin?: (ids: string[]) => number
  }
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  // Hover guardado pelo id da fatia (não pelo índice): se as fatias mudarem de ordem
  // depois de um clique, o destaque não fica preso numa fatia errada.
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  // Fatias não são <button>: a trava global de cliques não as cobre, então limita aqui.
  const lastClickRef = useRef(0)
  // No celular o toque dispara um "mouseenter" emulado sem o "mouseleave": o
  // destaque de hover ficava preso e o centro/esmaecimento não seguiam a seleção.
  // Hover só vale para mouse de verdade.
  const pointerTypeRef = useRef<string>('mouse')
  // Assinatura do conteúdo: a rosca só reanima quando os números mudam de verdade,
  // não a cada render (o Recharts reanima sempre que recebe um array novo).
  const signature = items.map(item => `${item.id}:${item.value}`).join('|') + `#${free?.value ?? ''}:${free?.label ?? ''}`
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { sorted, slices } = useMemo(() => buildSlices(items, free), [signature])
  const hovered = hoveredId ? slices.findIndex(slice => slice.id === hoveredId) : -1
  const setHovered = (index: number | null) => setHoveredId(index === null ? null : slices[index]?.id ?? null)
  const total = sorted.reduce((sum, item) => sum + item.value, 0) + (free && free.value > 0 ? free.value : 0)
  // Só conta seleções que existem nesta rosca (um filtro de outra lista não acende nada aqui).
  const selected = new Set(selectedIds.filter(id => sorted.some(item => item.id === id)))
  const hasSelection = selected.size > 0 || Boolean(free?.selected)
  const isSelected = (slice: Slice) => slice.free ? Boolean(free?.selected) : slice.members ? slice.members.some(id => selected.has(id)) : selected.has(slice.id)
  const freeSelected = Boolean(free?.selected) && (free?.value ?? 0) > 0
  const freeIntersection = freeSelected && selected.size > 0 && free?.freeWithin
  const selectedTotal = freeIntersection
    ? free!.freeWithin!(Array.from(selected))
    : sorted.filter(item => selected.has(item.id)).reduce((sum, item) => sum + item.value, 0) + (freeSelected ? free!.value : 0)
  const selectedCount = selected.size + (freeSelected ? 1 : 0)
  const selectedLabel = freeIntersection
    ? `${free?.label ?? 'Livres'} em ${selected.size === 1 ? (sorted.find(item => selected.has(item.id))?.label ?? '1 grupo') : `${selected.size} grupos`}`
    : selectedCount === 1
    ? (freeSelected && selected.size === 0 ? (free?.label ?? 'Livres') : (sorted.find(item => selected.has(item.id))?.label ?? 'selecionado'))
    : `${selectedCount} selecionados`
  const active = hovered >= 0 ? slices[hovered] : undefined

  const center = active
    ? { value: active.value, label: active.label, detail: `${pct(active.value, total)}% do total` }
    : hasSelection
      ? { value: selectedTotal, label: selectedLabel, detail: `${pct(selectedTotal, total)}% de ${total.toLocaleString('pt-BR')}` }
      : { value: total, label: totalLabel, detail: undefined }

  if (slices.length === 0) return null

  return (
    <div
      className={cn('relative mx-auto aspect-square w-full max-w-[200px] [&_.recharts-surface]:outline-none [&_path]:outline-none', className)}
      onMouseLeave={() => setHovered(null)}
      onPointerDownCapture={event => { pointerTypeRef.current = event.pointerType }}
      onPointerMoveCapture={event => { pointerTypeRef.current = event.pointerType }}
    >
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 200, height: 200 }}>
        <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          {free && (
            <defs>
              <pattern id="donut-livres" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="5" height="5" className="fill-slate-100 dark:fill-slate-800" />
                <rect width="2" height="5" className="fill-slate-400 dark:fill-slate-500" />
              </pattern>
            </defs>
          )}
          <Pie
            data={slices}
            dataKey="value"
            nameKey="label"
            innerRadius="70%"
            outerRadius="98%"
            startAngle={90}
            endAngle={-270}
            paddingAngle={slices.length > 1 ? 1.5 : 0}
            minAngle={2}
            stroke="none"
            isAnimationActive={!reduceMotion}
            animationDuration={600}
            animationEasing="ease-out"
            onMouseEnter={(_, index) => { if (pointerTypeRef.current === 'mouse') setHovered(index) }}
            onMouseLeave={() => setHovered(null)}
            onClick={(_, index) => {
              const now = performance.now()
              if (now - lastClickRef.current < 350) return
              lastClickRef.current = now
              if (pointerTypeRef.current !== 'mouse') setHovered(null)
              const slice = slices[index]
              if (slice?.free) free?.onSelect?.()
              else if (onSelect && slice && !slice.members) onSelect(slice.id)
            }}
          >
            {slices.map((slice, index) => {
              const dim = hovered >= 0 ? hovered !== index : hasSelection && !isSelected(slice)
              return (
                <Cell
                  key={slice.id}
                  fill={slice.free ? 'url(#donut-livres)' : slice.color}
                  className={cn(
                    slice.slot.fill,
                    'transition-opacity duration-300 ease-out',
                    dim && 'opacity-30',
                    (slice.free ? free?.onSelect : onSelect && !slice.members) && 'cursor-pointer'
                  )}
                />
              )
            })}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-[17%] flex flex-col items-center justify-center text-center" aria-live="polite">
        <span className="text-2xl font-bold leading-none text-slate-900 dark:text-white">{center.value.toLocaleString('pt-BR')}</span>
        <span className="mt-1 line-clamp-2 break-words px-1 text-[11px] font-medium leading-tight text-slate-500 dark:text-slate-400">{center.label}</span>
        {center.detail && <span className="mt-0.5 text-[10px] tabular-nums text-slate-400">{center.detail}</span>}
      </div>
    </div>
  )
}
