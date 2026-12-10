'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { AnimatedDialogFrame } from '@/components/layout/motion-primitives'

interface ConfirmDialogProps {
  title: string
  description: string
  /** Com requireReason, recebe a justificativa digitada. */
  onConfirm: (reason?: string) => void
  onCancel: () => void
  loading?: boolean
  /** Texto do botão de confirmação (padrão "Excluir"). */
  confirmLabel?: string
  /** Exige uma justificativa (mín. 5 caracteres) antes de confirmar. */
  requireReason?: boolean
}

export function ConfirmDialog({ title, description, onConfirm, onCancel, loading, confirmLabel = 'Excluir', requireReason = false }: ConfirmDialogProps) {
  const [open, setOpen] = useState(true)
  const [reason, setReason] = useState('')
  // Um clique por confirmação: libera de novo quando o pai termina (loading volta a false).
  const firedRef = useRef(false)
  useEffect(() => { if (!loading) firedRef.current = false }, [loading])
  const reasonId = useId()
  const reasonOk = !requireReason || reason.trim().length >= 5

  function handleCancel() {
    if (loading) return
    setOpen(false)
    onCancel()
  }

  return (
    <AnimatePresence>
      {open && (
        <AnimatedDialogFrame onClose={handleCancel} zClassName="z-[60]" className="max-w-sm rounded-xl border border-slate-100 p-6 dark:border-slate-800">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-950 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 ml-13">{description}</p>
          {requireReason && (
            <div className="mb-5">
              <label htmlFor={reasonId} className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Justificativa <span className="text-red-500">*</span>
              </label>
              <textarea
                id={reasonId}
                value={reason}
                onChange={event => setReason(event.target.value)}
                rows={3}
                maxLength={1000}
                autoFocus
                placeholder="Por que este registro está sendo excluído?"
                className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-400">Fica registrada na Auditoria e na Lixeira.</p>
            </div>
          )}
          <div className="flex gap-2 justify-end">
            <button
              onClick={handleCancel}
              disabled={loading}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              onClick={() => {
                if (firedRef.current || loading) return
                firedRef.current = true
                onConfirm(requireReason ? reason.trim() : undefined)
                // Se o pai não usa `loading`, libera depois de um instante.
                window.setTimeout(() => { if (!loading) firedRef.current = false }, 800)
              }}
              disabled={loading || !reasonOk}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white transition disabled:opacity-60"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {confirmLabel}
            </button>
          </div>
        </AnimatedDialogFrame>
      )}
    </AnimatePresence>
  )
}
