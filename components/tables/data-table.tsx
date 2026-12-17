'use client'

import {
  useReactTable, getCoreRowModel, flexRender,
  type ColumnDef, type SortingState,
} from '@tanstack/react-table'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DeadFace } from '@/components/icons/dead-face'

interface DataTableProps<T> {
  columns: ColumnDef<T, any>[]
  data: T[]
  total: number
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  onRowClick?: (row: T) => void
  isLoading?: boolean
  filters?: React.ReactNode
  sort?: string
  dir?: 'asc' | 'desc'
  onSort?: (field: string, dir: 'asc' | 'desc') => void
  /**
   * Ordenação clicando no cabeçalho. Desligue quando a página já tem um seletor
   * de ordenação nos filtros, para não haver dois controles fazendo a mesma coisa.
   */
  headerSorting?: boolean
  /** Chave para guardar as larguras das colunas no navegador (padrão: a rota da página). */
  storageKey?: string
}

const LARGURA_MINIMA = 64
const PREFIXO_LARGURAS = 'crc-table-widths:'

type Larguras = Record<string, number>

function lerLarguras(chave: string): Larguras | null {
  try {
    const bruto = window.localStorage.getItem(chave)
    if (!bruto) return null
    const valor = JSON.parse(bruto) as unknown
    if (!valor || typeof valor !== 'object') return null
    const larguras: Larguras = {}
    for (const [id, largura] of Object.entries(valor as Record<string, unknown>)) {
      if (typeof largura === 'number' && Number.isFinite(largura)) larguras[id] = Math.max(LARGURA_MINIMA, largura)
    }
    return Object.keys(larguras).length > 0 ? larguras : null
  } catch {
    return null
  }
}

function gravarLarguras(chave: string, larguras: Larguras | null) {
  try {
    if (larguras) window.localStorage.setItem(chave, JSON.stringify(larguras))
    else window.localStorage.removeItem(chave)
  } catch {
    // localStorage indisponível (modo privado/cota): segue sem salvar.
  }
}

// Larguras fixas: Math.random() dava uma largura no servidor e outra no navegador (erro de hidratação).
const SKELETON_WIDTHS = [62, 48, 78, 55, 70, 44, 84, 58, 66, 50]

function SkeletonRow({ cols, row = 0 }: { cols: number; row?: number }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, col) => (
        <td key={col} className="px-4 py-3">
          <div className="h-3.5 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" style={{ width: `${SKELETON_WIDTHS[(row * 3 + col) % SKELETON_WIDTHS.length]}%` }} />
        </td>
      ))}
    </tr>
  )
}

export function DataTable<T>({
  columns, data, total, page, totalPages,
  onPageChange, onRowClick, isLoading, filters, sort, dir, onSort, headerSorting = true, storageKey
}: DataTableProps<T>) {
  // Larguras das colunas ajustadas pelo usuário: ficam só no navegador
  // (localStorage), por página, nunca na conta. Sem ajuste, a tabela usa o
  // layout automático de sempre.
  const pathname = usePathname()
  const chaveLarguras = `${PREFIXO_LARGURAS}${storageKey ?? pathname ?? 'tabela'}`
  const [larguras, setLarguras] = useState<Larguras | null>(null)
  const larguraRef = useRef<Larguras | null>(null)
  const thRefs = useRef(new Map<string, HTMLTableCellElement>())
  useEffect(() => {
    const salvas = lerLarguras(chaveLarguras)
    larguraRef.current = salvas
    setLarguras(salvas)
  }, [chaveLarguras])

  const iniciarRedimensionamento = useCallback((colunaId: string, evento: React.PointerEvent<HTMLDivElement>) => {
    evento.preventDefault()
    evento.stopPropagation()
    // Primeiro ajuste: congela a largura atual de todas as colunas, para só a
    // arrastada mudar.
    const base: Larguras = { ...(larguraRef.current ?? {}) }
    thRefs.current.forEach((th, id) => {
      if (base[id] === undefined) base[id] = Math.round(th.getBoundingClientRect().width)
    })
    const inicioX = evento.clientX
    const inicial = base[colunaId] ?? LARGURA_MINIMA
    const alvo = evento.currentTarget
    alvo.setPointerCapture(evento.pointerId)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    const mover = (e: PointerEvent) => {
      const proximo = { ...base, [colunaId]: Math.max(LARGURA_MINIMA, Math.round(inicial + e.clientX - inicioX)) }
      larguraRef.current = proximo
      setLarguras(proximo)
    }
    const soltar = () => {
      alvo.removeEventListener('pointermove', mover)
      alvo.removeEventListener('pointerup', soltar)
      alvo.removeEventListener('pointercancel', soltar)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      gravarLarguras(chaveLarguras, larguraRef.current)
    }
    alvo.addEventListener('pointermove', mover)
    alvo.addEventListener('pointerup', soltar)
    alvo.addEventListener('pointercancel', soltar)
  }, [chaveLarguras])

  const restaurarLarguras = useCallback(() => {
    larguraRef.current = null
    setLarguras(null)
    gravarLarguras(chaveLarguras, null)
  }, [chaveLarguras])

  const larguraTotal = larguras
    ? Object.values(larguras).reduce((soma, largura) => soma + largura, 0)
    : 0

  const [sorting, setSorting] = useState<SortingState>([])

  // React Compiler não está ativo (next.config); o aviso de memoização do TanStack não se aplica.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      setSorting(next)
      // Propagar para a página pai se onSort fornecido
      if (onSort && next.length > 0) {
        onSort(next[0].id, next[0].desc ? 'desc' : 'asc')
      } else if (onSort && next.length === 0) {
        // clicou 3x — reset para default (ignorar ou definir default na página)
      }
    },
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,   // NOVO — desliga sort client-side
    pageCount: totalPages,
    enableSortingRemoval: false, // NOVO — alterna só asc/desc sem reset
    enableSorting: headerSorting,
  })

  useState(() => {
    if (sort) {
      setSorting([{ id: sort, desc: dir === 'desc' }])
    }
  })

  useEffect(() => {
  if (sort) setSorting([{ id: sort, desc: dir === 'desc' }])
}, [sort, dir])

  // Enquanto carrega a próxima página/busca, as linhas atuais ficam na tela
  // (esmaecidas, com uma barra de progresso) em vez de trocar por skeleton:
  // o skeleton só aparece quando ainda não há nenhuma linha para mostrar.
  const hasRows = table.getRowModel().rows.length > 0
  const showSkeleton = isLoading && !hasRows
  const refreshing = isLoading && hasRows

  // Sem pulo de tela e sem área vazia: ao filtrar (ex.: clicar num card do overview)
  // a tabela fica com poucas linhas e a página encolheria de uma vez, puxando o
  // scroll. Seguramos a altura anterior por um instante e depois encolhemos com
  // transição até o tamanho real, sem deixar um painel vazio enorme.
  const frameRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame || typeof ResizeObserver === 'undefined') return
    let lastHeight = 0
    let releaseTimer: number | undefined
    let clearTimer: number | undefined

    const naturalHeight = () => {
      const style = getComputedStyle(frame)
      const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
      return Array.from(frame.children)
        .filter(child => getComputedStyle(child).position !== 'absolute')
        .reduce((sum, child) => sum + (child as HTMLElement).offsetHeight, 0) + borders
    }

    const observer = new ResizeObserver(() => {
      const natural = naturalHeight()
      if (natural >= lastHeight || lastHeight === 0) {
        window.clearTimeout(releaseTimer)
        window.clearTimeout(clearTimer)
        frame.style.transition = ''
        frame.style.minHeight = ''
        lastHeight = natural
        return
      }
      // Encolheu: segura a altura anterior e solta suavemente.
      if (!frame.style.minHeight) {
        frame.style.transition = ''
        frame.style.minHeight = `${lastHeight}px`
      }
      lastHeight = natural
      window.clearTimeout(releaseTimer)
      window.clearTimeout(clearTimer)
      releaseTimer = window.setTimeout(() => {
        frame.style.transition = 'min-height 320ms ease'
        frame.style.minHeight = `${naturalHeight()}px`
        clearTimer = window.setTimeout(() => {
          frame.style.transition = ''
          frame.style.minHeight = ''
        }, 360)
      }, 450)
    })
    observer.observe(frame)
    for (const child of Array.from(frame.children)) observer.observe(child)
    return () => {
      observer.disconnect()
      window.clearTimeout(releaseTimer)
      window.clearTimeout(clearTimer)
    }
  }, [])

  return (
    <div className="flex flex-col gap-3">
      {/* Filters bar */}
      {filters && (
        <div className="flex flex-wrap gap-2 items-center">
          {filters}
        </div>
      )}

      <div
        ref={frameRef}
        className="relative flex flex-col bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden"
        aria-busy={isLoading || undefined}
      >
        {refreshing && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden" role="progressbar" aria-label="Carregando">
            <div className="h-full w-1/3 animate-[crc-table-progress_0.9s_ease-in-out_infinite] rounded-full bg-blue-500/80 motion-reduce:animate-none motion-reduce:w-full motion-reduce:opacity-60" />
          </div>
        )}
        {/* Table wrapper — horizontal scroll on small screens */}
        <div className="crc-scrollbar overflow-x-auto bg-slate-50/40 dark:bg-slate-950/20">
          <table
            className={cn('text-sm', larguras ? 'table-fixed' : 'w-full min-w-[600px]')}
            style={larguras ? { width: larguraTotal, minWidth: '100%' } : undefined}
          >
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      ref={el => {
                        if (el) thRefs.current.set(header.column.id, el)
                        else thRefs.current.delete(header.column.id)
                      }}
                      style={larguras?.[header.column.id] ? { width: larguras[header.column.id] } : undefined}
                      className="group/th relative px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis"
                    >
                      {header.isPlaceholder ? null : (
                        <div
                          className={cn('flex items-center gap-1', header.column.getCanSort() && 'cursor-pointer select-none')}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {header.column.getCanSort() && (
                            <span className="text-slate-300 dark:text-slate-600">
                              {header.column.getIsSorted() === 'asc'
                                ? <ChevronUp className="w-3 h-3" />
                                : header.column.getIsSorted() === 'desc'
                                  ? <ChevronDown className="w-3 h-3" />
                                  : <ChevronsUpDown className="w-3 h-3" />}
                            </span>
                          )}
                        </div>
                      )}
                      {/* Barra para arrastar e ajustar a largura (duplo clique restaura). */}
                      <div
                        role="separator"
                        aria-orientation="vertical"
                        aria-label="Ajustar largura da coluna"
                        data-allow-repeat
                        onPointerDown={evento => iniciarRedimensionamento(header.column.id, evento)}
                        onClick={evento => evento.stopPropagation()}
                        onDoubleClick={evento => { evento.stopPropagation(); restaurarLarguras() }}
                        className="absolute inset-y-0 right-0 z-10 flex w-2.5 cursor-col-resize touch-none select-none justify-center"
                      >
                        <span className="my-2 w-px rounded-full bg-slate-200 transition-colors group-hover/th:bg-slate-300 hover:!bg-blue-500 dark:bg-slate-700 dark:group-hover/th:bg-slate-600" />
                      </div>
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className={cn('divide-y divide-slate-50 transition-opacity duration-150 dark:divide-slate-800/60', refreshing && 'opacity-60')}>
              {showSkeleton
                ? Array.from({ length: 10 }).map((_, i) => <SkeletonRow key={i} row={i} cols={columns.length} />)
                : table.getRowModel().rows.length === 0
                  ? (
                    <tr>
                      <td colSpan={columns.length} className="px-4 py-16 text-center">
                        <div className="flex flex-col items-center gap-2 text-slate-400">
                          <DeadFace className="h-9 w-9 text-slate-400 dark:text-slate-500" strokeWidth={1.75} />
                          <span className="text-sm">Nenhum registro encontrado.</span>
                        </div>
                      </td>
                    </tr>
                  )
                  : table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => onRowClick?.(row.original)}
                      className={cn(
                        'transition-colors',
                        onRowClick && 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      )}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className={cn('px-4 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap text-sm', larguras && 'overflow-hidden text-ellipsis')}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))
              }
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-50 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {total.toLocaleString('pt-BR')} registro{total !== 1 ? 's' : ''}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Página anterior"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs text-slate-600 dark:text-slate-400 min-w-[80px] text-center">
              {page} / {totalPages || 1}
            </span>
            <button
              type="button"
              aria-label="Próxima página"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
