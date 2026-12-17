'use client'

import { useState } from 'react'
import { X, Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { ColaboradoresMultiSelect, type ColaboradorEscolhido } from '@/components/modals/colaboradores-multi-select'
import { SetorSelect } from '@/components/modals/setor-select'
import { LocalidadeSelect } from '@/components/modals/localidade-select'
import { useCreate } from '@/hooks/use-create'
import { AnimatedSheetFrame } from '@/components/layout/motion-primitives'

const schema = z.object({
  modelo: z.string().optional().nullable(),
  endereco_ip: z.string().optional().nullable(),
  endereco_mac: z.string().optional().nullable(),
  chip: z.boolean().optional(),
  status: z.boolean().optional(),
})
type FormData = z.infer<typeof schema>

interface Props { onClose: () => void; onRefresh: () => void }

export function CriarAparelhoModal({ onClose, onRefresh }: Props) {
  const { createComAlocacao, saving } = useCreate('aparelhos')
  const [colabs, setColabs] = useState<ColaboradorEscolhido[]>([])
  const [savingAlocacao, setSavingAlocacao] = useState(false)
  const [setorId, setSetorId] = useState<string | null>(null)
  const [localidadeId, setLocalidadeId] = useState<string | null>(null)

  const { register, handleSubmit } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { chip: false, status: true },
  })

  async function onSubmit(data: FormData) {
    const aparelho = await createComAlocacao({ ...data, setor_id: setorId, localidade_id: localidadeId }, colabs.length ? { colaboradores_ids: colabs.map(c => c.id) } : null)
    if (!aparelho) return
    if ((aparelho as any).__solicitacaoInventario) {
      onRefresh()
      onClose()
      return
    }

    if (colabs.length) {
      setSavingAlocacao(true)
      let falhas = 0
      for (const colab of colabs) {
        try {
          const res = await fetch('/api/alocacoes/aparelhos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ aparelho_id: aparelho.id, colaborador_id: colab.id }),
          })
          if (!res.ok) throw new Error()
        } catch {
          falhas += 1
        }
      }
      setSavingAlocacao(false)
      if (falhas === 0) toast.success(`Aparelho criado e alocado a ${colabs.length} colaborador${colabs.length === 1 ? '' : 'es'}!`)
      else toast.warning(`Aparelho criado, mas ${falhas} alocaç${falhas === 1 ? 'ão' : 'ões'} não ${falhas === 1 ? 'foi feita' : 'foram feitas'}.`)
    }

    onRefresh()
    onClose()
  }

  const inp = "w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
  const lbl = "block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"

  return (
    <AnimatedSheetFrame onClose={onClose}>
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Novo Aparelho</h2>
          <button aria-label="Fechar" type="button" onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <form id="criar-ap-form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><label className={lbl}>Modelo</label><input {...register('modelo')} className={inp} /></div>
              <div><label className={lbl}>Endereço IP</label><input {...register('endereco_ip')} className={inp} /></div>
              <div><label className={lbl}>Endereço MAC</label><input {...register('endereco_mac')} className={inp} /></div>
              <div className="col-span-2">
                <label className={lbl}>Setor</label>
                <SetorSelect
                  value={setorId}
                  onChange={(id) => setSetorId(id)}
                />
              </div>
              <div className="col-span-2">
                <label className={lbl}>Localidade</label>
                <LocalidadeSelect
                  value={localidadeId}
                  onChange={(id) => { setLocalidadeId(id) }}
                />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input type="checkbox" id="chip-criar" {...register('chip')} className="w-4 h-4 rounded border-slate-300 text-blue-600" />
                <label htmlFor="chip-criar" className="text-sm text-slate-700 dark:text-slate-300 cursor-pointer">Com chip</label>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input type="checkbox" id="status-criar" {...register('status')} className="w-4 h-4 rounded border-slate-300 text-blue-600" />
                <label htmlFor="status-criar" className="text-sm text-slate-700 dark:text-slate-300 cursor-pointer">Ativo</label>
              </div>

              <div className="col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className={`${lbl} mb-2`}>Alocar a colaboradores (opcional)</label>
                <ColaboradoresMultiSelect value={colabs} onChange={setColabs} />
              </div>
            </div>
          </form>
        </div>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">Cancelar</button>
          <button type="submit" form="criar-ap-form" disabled={saving || savingAlocacao}
            className="flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60 transition">
            {(saving || savingAlocacao) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Criar aparelho
          </button>
        </div>
    </AnimatedSheetFrame>
  )
}
