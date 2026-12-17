'use client'

import { CalendarRange } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DatePicker } from '@/components/ui/date-picker'

export type Periodo = { de: string; ate: string }

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Últimos N dias, contando hoje (30 dias = hoje e os 29 anteriores). */
export function ultimosDias(n: number): Periodo {
  const hoje = new Date()
  const inicio = new Date(hoje)
  inicio.setDate(hoje.getDate() - (n - 1))
  return { de: iso(inicio), ate: iso(hoje) }
}

export const PERIODO_PADRAO = ultimosDias(30)

/** Garante de <= ate, nada depois de hoje e nada antes do primeiro registro (`primeira`); `mudou` diz qual ponta a pessoa mexeu. */
export function limitarPeriodo(p: Periodo, mudou: 'de' | 'ate' = 'ate', primeira?: string): Periodo {
  const hoje = iso(new Date())
  let { de, ate } = p
  if (!de && !ate) return ultimosDias(30)
  if (!ate || ate > hoje) ate = hoje
  if (!de) de = primeira ?? ate
  if (primeira && de < primeira) de = primeira
  if (primeira && ate < primeira) ate = primeira
  if (de > ate) { if (mudou === 'de') ate = de; else de = ate }
  return { de, ate }
}

const PRESETS: Array<{ rotulo: string; dias: number }> = [
  { rotulo: '7 dias', dias: 7 },
  { rotulo: '30 dias', dias: 30 },
  { rotulo: '60 dias', dias: 60 },
]

export function PeriodoFiltro({ periodo, onChange, primeiraData }: { periodo: Periodo; onChange: (periodo: Periodo) => void; primeiraData?: string }) {
  const hoje = iso(new Date())
  const tudoAtivo = Boolean(primeiraData) && periodo.de === primeiraData && periodo.ate === hoje
  function ativo(dias: number) {
    const p = ultimosDias(dias)
    return periodo.de === p.de && periodo.ate === p.ate
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <CalendarRange className="h-3.5 w-3.5 text-slate-400" aria-hidden />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Período">
        {PRESETS.map(p => (
          <button
            key={p.rotulo}
            type="button"
            aria-pressed={ativo(p.dias)}
            onClick={() => onChange(ultimosDias(p.dias))}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              ativo(p.dias)
                ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-300'
                : 'border-slate-200 text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:text-slate-300'
            )}
          >
            {p.rotulo}
          </button>
        ))}
        {primeiraData && (
          <button
            type="button"
            aria-pressed={tudoAtivo}
            onClick={() => onChange({ de: primeiraData, ate: hoje })}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              tudoAtivo
                ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-300'
                : 'border-slate-200 text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:text-slate-300'
            )}
          >
            Tudo
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <DatePicker
          ariaLabel="Data inicial"
          value={periodo.de}
          min={primeiraData}
          max={periodo.ate || hoje}
          onChange={v => onChange(limitarPeriodo({ ...periodo, de: v }, 'de', primeiraData))}
        />
        <span>até</span>
        <DatePicker
          ariaLabel="Data final"
          value={periodo.ate}
          min={periodo.de || primeiraData}
          max={hoje}
          alinharDireita
          onChange={v => onChange(limitarPeriodo({ ...periodo, ate: v }, 'ate', primeiraData))}
        />
      </div>
    </div>
  )
}
