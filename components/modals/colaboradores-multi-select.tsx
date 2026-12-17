'use client'
import { useState } from 'react'
import { Search, X, Loader2 } from 'lucide-react'
import { useColaboradoresSearch } from '@/hooks/use-colaboradores-search'

export interface ColaboradorEscolhido { id: string; nome: string }

interface Props {
  value: ColaboradorEscolhido[]
  onChange: (valor: ColaboradorEscolhido[]) => void
  placeholder?: string
}

/** Escolha de vários colaboradores: cada escolha vira uma etiqueta que dá para remover; quem já foi escolhido sai da lista. */
export function ColaboradoresMultiSelect({ value, onChange, placeholder = 'Buscar colaborador para adicionar...' }: Props) {
  const { colaboradores, loading, search, setSearch } = useColaboradoresSearch()
  const [open, setOpen] = useState(false)
  const escolhidos = new Set(value.map(c => c.id))
  const opcoes = colaboradores.filter(c => !escolhidos.has(c.id))

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map(c => (
            <li key={c.id} className="flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 py-1 pl-3 pr-1.5 text-xs text-green-800 dark:border-green-800 dark:bg-green-950/40 dark:text-green-300">
              <span className="max-w-[14rem] truncate">{c.nome}</span>
              <button type="button" aria-label={`Remover ${c.nome}`} onClick={() => onChange(value.filter(x => x.id !== c.id))} className="rounded-full p-0.5 text-green-600 transition hover:bg-green-200/60 dark:text-green-400 dark:hover:bg-green-900/50">
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <div className="flex cursor-text items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800" onClick={() => setOpen(true)}>
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => { setSearch(e.target.value); setOpen(true) }}
            onFocus={() => setOpen(true)}
            placeholder={placeholder}
            className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder-slate-400 dark:text-slate-100"
          />
          {loading && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" />}
        </div>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
              {opcoes.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">{loading ? 'Buscando...' : 'Nenhum colaborador encontrado.'}</p>
              ) : (
                opcoes.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => { onChange([...value, { id: c.id, nome: c.nome }]); setSearch('') }}
                    className="flex w-full flex-col items-start px-3 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <span className="text-sm text-slate-900 dark:text-slate-100">{c.nome}</span>
                    {c.setor_nome && <span className="text-xs text-slate-400">{c.setor_nome}</span>}
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
