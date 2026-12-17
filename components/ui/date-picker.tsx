'use client'

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const DIAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function parse(v: string) {
  const [y, m, d] = v.split('-').map(Number)
  return new Date(y, m - 1, d)
}
function formatar(v: string) {
  if (!v) return ''
  const [y, m, d] = v.split('-')
  return `${d}/${m}/${y}`
}

/** Seletor de data do próprio sistema (no lugar do calendário nativo do navegador/Windows). Datas em YYYY-MM-DD. */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  placeholder = 'dd/mm/aaaa',
  ariaLabel,
  alinharDireita = false,
  className,
}: {
  value: string
  onChange: (valor: string) => void
  min?: string
  max?: string
  placeholder?: string
  ariaLabel: string
  alinharDireita?: boolean
  className?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [mes, setMes] = useState(() => (value ? parse(value) : new Date()))
  const raiz = useRef<HTMLDivElement>(null)
  const meuId = useId()
  const [deslocamento, setDeslocamento] = useState(0)

  // Só um calendário aberto por vez: abrir outro, clicar em qualquer coisa fora, focar outro campo ou Esc fecham este.
  useEffect(() => {
    function outroAbriu(e: Event) { if ((e as CustomEvent<string>).detail !== meuId) setAberto(false) }
    window.addEventListener('datepicker:open', outroAbriu)
    return () => window.removeEventListener('datepicker:open', outroAbriu)
  }, [meuId])

  useEffect(() => {
    if (!aberto) return
    function fora(e: Event) { if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false) }
    function esc(e: KeyboardEvent) { if (e.key === 'Escape') { e.stopPropagation(); setAberto(false) } }
    document.addEventListener('pointerdown', fora, true)
    document.addEventListener('mousedown', fora, true)
    document.addEventListener('focusin', fora, true)
    document.addEventListener('keydown', esc, true)
    return () => {
      document.removeEventListener('pointerdown', fora, true)
      document.removeEventListener('mousedown', fora, true)
      document.removeEventListener('focusin', fora, true)
      document.removeEventListener('keydown', esc, true)
    }
  }, [aberto])

  // Mantém o calendário dentro da tela (telas estreitas): empurra para o lado se passar da borda.
  useLayoutEffect(() => {
    if (!aberto || !raiz.current) { setDeslocamento(0); return }
    // Calcula pela caixa do botão (a animação de entrada distorce a medida do próprio calendário).
    const base = raiz.current.getBoundingClientRect()
    const largura = 256
    const esquerda = alinharDireita ? base.right - largura : base.left
    const direita = esquerda + largura
    const margem = 8
    if (esquerda < margem) setDeslocamento(margem - esquerda)
    else if (direita > window.innerWidth - margem) setDeslocamento(window.innerWidth - margem - direita)
    else setDeslocamento(0)
  }, [aberto, mes, alinharDireita])

  const dias = useMemo(() => {
    const primeiro = new Date(mes.getFullYear(), mes.getMonth(), 1)
    const total = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate()
    const celulas: Array<string | null> = Array(primeiro.getDay()).fill(null)
    for (let d = 1; d <= total; d += 1) celulas.push(iso(new Date(mes.getFullYear(), mes.getMonth(), d)))
    return celulas
  }, [mes])

  const hoje = iso(new Date())
  const bloqueado = (v: string) => Boolean((min && v < min) || (max && v > max))
  const temAnterior = !min || iso(new Date(mes.getFullYear(), mes.getMonth(), 1)) > min.slice(0, 8) + '01'
  const temProximo = !max || iso(new Date(mes.getFullYear(), mes.getMonth() + 1, 1)) <= max
  const irMes = (n: number) => setMes(m => new Date(m.getFullYear(), m.getMonth() + n, 1))

  return (
    <div ref={raiz} className={cn('relative', className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        onClick={() => {
          if (!aberto) {
            if (value) setMes(parse(value))
            window.dispatchEvent(new CustomEvent('datepicker:open', { detail: meuId }))
          }
          setAberto(o => !o)
        }}
        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 transition hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600"
      >
        <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden />
        <span className={cn('tabular-nums', !value && 'text-slate-400')}>{value ? formatar(value) : placeholder}</span>
      </button>

      {aberto && (
        <div
          style={deslocamento ? { transform: `translateX(${deslocamento}px)` } : undefined}
          role="dialog"
          aria-label={ariaLabel}
          className={cn(
            'crc-pop absolute z-50 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-800',
            alinharDireita ? 'right-0' : 'left-0'
          )}
        >
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Mês anterior" onClick={() => irMes(-1)} className={cn('rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700', !temAnterior && 'invisible')} tabIndex={temAnterior ? 0 : -1} aria-hidden={!temAnterior}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-100">{MESES[mes.getMonth()]} {mes.getFullYear()}</span>
            <button type="button" aria-label="Próximo mês" onClick={() => irMes(1)} className={cn('rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700', !temProximo && 'invisible')} tabIndex={temProximo ? 0 : -1} aria-hidden={!temProximo}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-semibold uppercase text-slate-400">
            {DIAS.map((d, i) => <span key={i} className="py-1">{d}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {dias.map((v, i) => v === null ? <span key={`v${i}`} /> : (
              <button
                key={v}
                type="button"
                disabled={bloqueado(v)}
                aria-pressed={v === value}
                onClick={() => { onChange(v); setAberto(false) }}
                className={cn(
                  'aspect-square rounded-md text-xs tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                  v === value
                    ? 'bg-blue-500 font-semibold text-white'
                    : bloqueado(v)
                      ? 'cursor-not-allowed text-slate-300 dark:text-slate-600'
                      : 'text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-blue-950/40',
                  v === hoje && v !== value && 'ring-1 ring-blue-400/60'
                )}
              >
                {Number(v.slice(8))}
              </button>
            ))}
          </div>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              disabled={bloqueado(hoje)}
              onClick={() => { onChange(hoje); setAberto(false) }}
              className="rounded-md px-2 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-40 dark:text-blue-400 dark:hover:bg-blue-950/30"
            >
              Hoje
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
