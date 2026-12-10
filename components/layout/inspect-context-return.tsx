'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, ChevronUp, History, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import {
  clearInspectHistory,
  consumePendingInspectPreview,
  createInspectContext,
  getInspectPreviewFromContext,
  getReturnOptions,
  INSPECT_CONTEXT_HISTORY_EVENT,
  readInspectHistory,
  updateInspectHistory,
  writePendingInspectPreview,
  writeInspectHistory,
  type InspectContext,
} from '@/lib/navigation-context'
import { AnimatedFloat } from '@/components/layout/motion-primitives'

const BASE_BOTTOM_OFFSET = 20
const FLOATING_STACK_GAP = 12
const RETURN_CONTROL_FALLBACK_HEIGHT = 64
const RETURN_CONTROL_WIDTH = 320

const COMPACT_BUTTON_SIZE = 44
const COMPACT_SHEET_GAP = 10

type FloatingStackPosition = {
  bottom: number
  right: number
}

type FloatingPositions = {
  /** Barra completa ("Voltar" + título). */
  full: FloatingStackPosition
  /** Botão redondo: fora do painel lateral, colado no canto inferior esquerdo dele. */
  compact: FloatingStackPosition
  /** Painel aberto sem espaço para a barra completa ao lado. */
  sheetTooTight: boolean
}

function getBottomRightOccupiedOffset(minBottom: number) {
  if (typeof window === 'undefined') return minBottom

  const sheetFooterRects = Array.from(document.querySelectorAll<HTMLElement>('[data-animated-sheet-frame] > div:last-child'))
    .map(element => element.getBoundingClientRect())
    .filter(rect => (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.right >= window.innerWidth - 24 &&
      rect.bottom >= window.innerHeight - 24
    ))
  // Barras fixas no rodapé da página (ex.: Overview/Registros no celular): o
  // "Voltar" fica sempre acima delas. Marque-as com data-floating-bottom-bar.
  const bottomBarRects = Array.from(document.querySelectorAll<HTMLElement>('[data-floating-bottom-bar]'))
    .map(element => element.getBoundingClientRect())
    .filter(rect => rect.width > 0 && rect.height > 0 && rect.bottom >= window.innerHeight - 40)
  sheetFooterRects.push(...bottomBarRects)

  if (sheetFooterRects.length === 0) return minBottom

  const highestOccupiedTop = Math.min(...sheetFooterRects.map(rect => rect.top))
  return Math.max(minBottom, window.innerHeight - highestOccupiedTop + FLOATING_STACK_GAP)
}

function getSideSheetReturnPosition() {
  if (typeof window === 'undefined') {
    return { bottom: BASE_BOTTOM_OFFSET, right: BASE_BOTTOM_OFFSET }
  }

  const sheet = document.querySelector<HTMLElement>('[data-animated-sheet-frame]')
  const rect = sheet?.getBoundingClientRect()
  const overlaySpace = rect ? rect.left : 0
  const enoughOverlaySpace = overlaySpace >= RETURN_CONTROL_WIDTH + (BASE_BOTTOM_OFFSET * 2)

  if (!rect || !enoughOverlaySpace) {
    return {
      bottom: getBottomRightOccupiedOffset(BASE_BOTTOM_OFFSET),
      right: BASE_BOTTOM_OFFSET,
    }
  }

  return {
    bottom: BASE_BOTTOM_OFFSET,
    right: Math.max(BASE_BOTTOM_OFFSET, window.innerWidth - rect.left + BASE_BOTTOM_OFFSET),
  }
}

function getCompactReturnPosition(): { position: FloatingStackPosition; sheetTooTight: boolean } {
  const fallback = { bottom: getBottomRightOccupiedOffset(BASE_BOTTOM_OFFSET), right: BASE_BOTTOM_OFFSET }
  if (typeof window === 'undefined') return { position: fallback, sheetTooTight: false }

  const sheet = document.querySelector<HTMLElement>('[data-animated-sheet-frame]')
  const rect = sheet?.getBoundingClientRect()
  if (!rect || rect.width === 0) return { position: fallback, sheetTooTight: false }

  const sheetTooTight = rect.left < RETURN_CONTROL_WIDTH + (BASE_BOTTOM_OFFSET * 2)
  // Cabe ao lado esquerdo do painel: fica fora dele, alinhado ao rodapé.
  if (rect.left >= COMPACT_BUTTON_SIZE + COMPACT_SHEET_GAP * 2) {
    return {
      position: {
        bottom: Math.max(BASE_BOTTOM_OFFSET, window.innerHeight - rect.bottom + BASE_BOTTOM_OFFSET),
        right: window.innerWidth - rect.left + COMPACT_SHEET_GAP,
      },
      sheetTooTight,
    }
  }
  // Painel ocupa a tela inteira: não há "fora"; fica acima do rodapé.
  return { position: fallback, sheetTooTight }
}

function getFloatingStackPosition(): FloatingPositions {
  const compact = getCompactReturnPosition()
  return { full: getSideSheetReturnPosition(), compact: compact.position, sheetTooTight: compact.sheetTooTight }
}

function useFloatingStackPosition() {
  const [position, setPosition] = useState<FloatingPositions>(() => getFloatingStackPosition())

  useEffect(() => {
    let frame = 0
    const timeouts: number[] = []

    function clearScheduledTimeouts() {
      while (timeouts.length > 0) {
        const timeout = timeouts.pop()
        if (timeout) window.clearTimeout(timeout)
      }
    }

    function readPosition() {
      setPosition(getFloatingStackPosition())
    }

    function scheduleRead(delay = 0) {
      if (delay > 0) {
        const timeout = window.setTimeout(readPosition, delay)
        timeouts.push(timeout)
        return
      }

      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(readPosition)
      })
    }

    function update() {
      clearScheduledTimeouts()
      scheduleRead()
      scheduleRead(80)
      scheduleRead(180)
      scheduleRead(320)
      scheduleRead(520)
    }

    update()

    const observer = new MutationObserver(update)
    observer.observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ['class', 'style', 'data-mounted', 'data-removed'],
    })

    window.addEventListener('resize', update)

    return () => {
      window.cancelAnimationFrame(frame)
      clearScheduledTimeouts()
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  return position
}

/** Só vira botão redondo quando a barra completa (320px + margens) não cabe na tela. */
const COMPACT_QUERY = `(max-width: ${RETURN_CONTROL_WIDTH + BASE_BOTTOM_OFFSET * 2 - 1}px)`

function useCompactReturn() {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY)
    const update = () => setCompact(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return compact
}

/**
 * Menu lateral do celular aberto e a barra completa ficaria por cima dele:
 * vira o botão redondo no canto direito (sobre a área escurecida).
 */
function useMobileMenuCovered(fullRight: number) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [covered, setCovered] = useState(false)
  useEffect(() => {
    const read = () => setMenuOpen(document.documentElement.dataset.inventoryMobileMenu === 'open')
    read()
    window.addEventListener('inventory-mobile-menu-toggle', read)
    return () => window.removeEventListener('inventory-mobile-menu-toggle', read)
  }, [])
  useEffect(() => {
    if (!menuOpen) {
      setCovered(false)
      return
    }
    const measure = () => {
      const drawer = document.querySelector<HTMLElement>('[data-mobile-drawer]')
      if (!drawer) return setCovered(false)
      // Largura do menu aberto (o elemento pode ainda estar entrando na tela).
      const drawerRight = drawer.offsetLeft + drawer.offsetWidth
      const barLeft = window.innerWidth - fullRight - RETURN_CONTROL_WIDTH
      setCovered(barLeft < drawerRight)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [menuOpen, fullRight])
  return covered
}

export function InspectContextReturn() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const returnRef = useRef<HTMLDivElement | null>(null)
  const [history, setHistory] = useState<InspectContext[]>([])
  const [open, setOpen] = useState(false)
  const searchString = searchParams.toString()
  const currentHref = `${pathname}${searchString ? `?${searchString}` : ''}`
  const positions = useFloatingStackPosition()
  const narrowScreen = useCompactReturn()
  // Barra completa sempre que couber; botão redondo só quando não cabe na tela
  // ou ao lado do painel lateral aberto.
  const menuCovered = useMobileMenuCovered(positions.full.right)
  const compact = narrowScreen || positions.sheetTooTight || menuCovered
  const floatingPosition = menuCovered
    ? { bottom: positions.full.bottom, right: BASE_BOTTOM_OFFSET }
    : compact ? positions.compact : positions.full
  const avoidingSideSheet = floatingPosition.right > BASE_BOTTOM_OFFSET

  useEffect(() => {
    const href = `${pathname}${searchString ? `?${searchString}` : ''}`
    const preview = consumePendingInspectPreview(window.sessionStorage, href)
    const current = createInspectContext(pathname, searchString, Date.now(), preview)
    const storedHistory = readInspectHistory(window.sessionStorage)

    if (current) {
      const nextHistory = updateInspectHistory(storedHistory, current)
      writeInspectHistory(window.sessionStorage, nextHistory)
      const timeout = window.setTimeout(() => setHistory(nextHistory), 0)
      return () => window.clearTimeout(timeout)
    }

    const timeout = window.setTimeout(() => {
      setHistory(readInspectHistory(window.sessionStorage))
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [pathname, searchString])

  useEffect(() => {
    function handleHistoryUpdate() {
      setHistory(readInspectHistory(window.sessionStorage))
    }

    window.addEventListener(INSPECT_CONTEXT_HISTORY_EVENT, handleHistoryUpdate)
    return () => window.removeEventListener(INSPECT_CONTEXT_HISTORY_EVENT, handleHistoryUpdate)
  }, [])

  const options = getReturnOptions(history, currentHref)
  const visible = options.length > 0
  const primary = options[0]

  useEffect(() => {
    if (!visible || avoidingSideSheet) {
      document.documentElement.style.removeProperty('--crc-sonner-bottom')
      return
    }

    function updateSonnerStackReserve() {
      const height = returnRef.current?.getBoundingClientRect().height || RETURN_CONTROL_FALLBACK_HEIGHT
      document.documentElement.style.setProperty(
        '--crc-sonner-bottom',
        `${floatingPosition.bottom + height + FLOATING_STACK_GAP}px`,
      )
    }

    updateSonnerStackReserve()

    const observer = new ResizeObserver(updateSonnerStackReserve)
    if (returnRef.current) observer.observe(returnRef.current)
    window.addEventListener('resize', updateSonnerStackReserve)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateSonnerStackReserve)
      document.documentElement.style.removeProperty('--crc-sonner-bottom')
    }
  }, [avoidingSideSheet, floatingPosition.bottom, visible])

  // Reserva espaço no fim das áreas roláveis (página e painel lateral) do tamanho
  // do controle, para ele nunca ficar por cima do último conteúdo (globals.css).
  useEffect(() => {
    const root = document.documentElement
    if (!visible) {
      root.removeAttribute('data-crc-return')
      root.style.removeProperty('--crc-return-reserve')
      return
    }
    function updateReserve() {
      const height = returnRef.current?.getBoundingClientRect().height || RETURN_CONTROL_FALLBACK_HEIGHT
      root.setAttribute('data-crc-return', '')
      root.style.setProperty('--crc-return-reserve', `${height + floatingPosition.bottom + FLOATING_STACK_GAP}px`)
    }
    updateReserve()
    const observer = new ResizeObserver(updateReserve)
    if (returnRef.current) observer.observe(returnRef.current)
    return () => {
      observer.disconnect()
      root.removeAttribute('data-crc-return')
      root.style.removeProperty('--crc-return-reserve')
    }
  }, [visible, compact, floatingPosition.bottom])

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null
      if (target && returnRef.current?.contains(target)) return
      setOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown, true)
    return () => document.removeEventListener('pointerdown', handlePointerDown, true)
  }, [open])

  function handleReturn(context: InspectContext) {
    setOpen(false)
    writePendingInspectPreview(window.sessionStorage, context.href, getInspectPreviewFromContext(context))
    router.push(context.href)
  }

  function handleDismiss() {
    clearInspectHistory(window.sessionStorage)
    setHistory([])
    setOpen(false)
  }

  const returnControlStyle: CSSProperties = {
    bottom: floatingPosition.bottom,
    right: floatingPosition.right,
  }

  return (
    <AnimatePresence>
      {visible && primary && compact && (
        <AnimatedFloat
          className="fixed z-50 transition-[bottom,right] duration-300 ease-out motion-reduce:transition-none"
          ref={returnRef}
          style={returnControlStyle}
        >
          <button
            type="button"
            onClick={() => handleReturn(primary)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-slate-950/25 transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-slate-950"
            aria-label={`Voltar para ${primary.title}`}
            title={`Voltar para ${primary.title}`}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        </AnimatedFloat>
      )}
      {visible && primary && !compact && (
        <AnimatedFloat
          className="fixed z-50 w-[min(320px,calc(100vw-2rem))] rounded-full border border-slate-200 bg-white/95 p-1.5 shadow-xl shadow-slate-950/15 backdrop-blur transition-[bottom,right] duration-300 ease-out motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900/95"
          ref={returnRef}
          style={returnControlStyle}
        >
          <AnimatePresence>
            {open && (
              <motion.div
                className="absolute bottom-[calc(100%+0.5rem)] right-0 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-xl shadow-slate-950/15 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.98 }}
                transition={{ duration: 0.16 }}
              >
                <div className="flex items-center gap-2 px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <History className="h-3.5 w-3.5" />
                  Histórico recente
                </div>
                <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/80 p-1 dark:border-slate-800 dark:bg-slate-950/60">
                  {options.map(item => (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => handleReturn(item)}
                      className="w-full rounded-lg px-2.5 py-2 text-left transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 dark:hover:bg-slate-900"
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {item.title}
                          </span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                            {item.label}{item.subtitle ? ` · ${item.subtitle}` : ''}
                          </span>
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleReturn(primary)}
              className="group flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-blue-600 px-3 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-slate-950"
              aria-label={`Voltar para ${primary.title}`}
              title={`Voltar para ${primary.title}`}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-left">
                <span className="block truncate leading-4">Voltar</span>
                <span className="block truncate text-[11px] font-semibold leading-3 text-blue-100">{primary.title}</span>
              </span>
            </button>
            {options.length > 1 && (
              <button
                type="button"
                onClick={() => setOpen(value => !value)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                aria-expanded={open}
                aria-label="Abrir histórico de navegação"
                title="Histórico"
              >
                <ChevronUp className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
              </button>
            )}
          <button
            type="button"
            onClick={handleDismiss}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Ocultar retorno de contexto"
            title="Ocultar"
          >
            <X className="h-4 w-4" />
          </button>
          </div>
        </AnimatedFloat>
      )}
    </AnimatePresence>
  )
}
