'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2, Plus, Search, X, Link2, ArrowRightLeft, Unlink } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useDebounce } from '@/hooks/use-debounce'

export const TIPOS = [
  { chave: 'colaboradores', label: 'Colaboradores' },
  { chave: 'maquinas', label: 'Máquinas' },
  { chave: 'notebooks', label: 'Notebooks' },
  { chave: 'ramais', label: 'Ramais' },
  { chave: 'racks', label: 'Racks' },
] as const
const SINGULAR: Record<string, string> = { colaboradores: 'Colaborador', maquinas: 'Máquina', notebooks: 'Notebook', ramais: 'Ramal', racks: 'Rack' }
export type TipoChave = (typeof TIPOS)[number]['chave']

export interface MembroEscolhido { tipo: TipoChave; id: string; rotulo: string; setor_nome: string | null }
interface Opcao { id: string; rotulo: string; setor_id: string | null; setor_nome: string | null }
interface Previa { tipo: TipoChave; id: string; rotulo: string; setor_id: string | null; setor_nome: string | null; motivo: 'selecionado' | 'vinculado'; ja_no_setor: boolean }

export interface NovaAlocacaoEscolhida { colaborador_id: string; colaborador_nome: string; tipo: 'maquinas' | 'notebooks' | 'ramais'; item_id: string; item_rotulo: string }
interface Liberada { id: string; colaborador_nome: string; item_rotulo: string }

interface Props {
  value: MembroEscolhido[]
  novas: NovaAlocacaoEscolhida[]
  onNovasChange: (valor: NovaAlocacaoEscolhida[]) => void
  onChange: (valor: MembroEscolhido[]) => void
  /** Setor que está sendo editado (itens que já estão nele ficam de fora do aviso de troca). */
  setorId?: string | null
  levarVinculados: boolean
  excluidos: string[]
  onExcluidosChange: (valor: string[]) => void
  onLevarVinculadosChange: (valor: boolean) => void
}

/** Escolha de colaboradores e itens para pôr no setor; mostra o que já está em outro setor e o que vai junto por vínculo. */
export function SetorMembros({ value, onChange, setorId, levarVinculados, onLevarVinculadosChange, excluidos, onExcluidosChange, novas, onNovasChange }: Props) {
  const [tipo, setTipo] = useState<TipoChave>('colaboradores')
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(false)
  const [opcoes, setOpcoes] = useState<Opcao[]>([])
  const [carregando, setCarregando] = useState(false)
  const [previa, setPrevia] = useState<Previa[]>([])
  const [liberadas, setLiberadas] = useState<Liberada[]>([])
  const [equipamentos, setEquipamentos] = useState<Previa[]>([])
  const buscaDebounced = useDebounce(busca, 250)

  useEffect(() => {
    if (!aberto) return
    let cancelado = false
    setCarregando(true)
    fetch(`/api/setores/membros?tipo=${tipo}&search=${encodeURIComponent(buscaDebounced)}`)
      .then(r => (r.ok ? r.json() : { data: [] }))
      .then(j => { if (!cancelado) setOpcoes(j.data ?? []) })
      .finally(() => { if (!cancelado) setCarregando(false) })
    return () => { cancelado = true }
  }, [tipo, buscaDebounced, aberto])

  const chaveSelecao = useMemo(() => value.map(v => `${v.tipo}:${v.id}`).join(','), [value])
  useEffect(() => {
    if (!value.length) { setPrevia([]); setLiberadas([]); setEquipamentos([]); return }
    let cancelado = false
    const membros: Record<string, string[]> = {}
    for (const v of value) (membros[v.tipo] ??= []).push(v.id)
    fetch('/api/setores/membros', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ membros, setor_id: setorId ?? null, levar_vinculados: levarVinculados, excluir_vinculados: excluidos }),
    })
      .then(r => (r.ok ? r.json() : { plano: [] }))
      .then(j => { if (!cancelado) { setPrevia(j.plano ?? []); setLiberadas(j.liberacoes ?? []); setEquipamentos(j.equipamentos ?? []) } })
    return () => { cancelado = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveSelecao, setorId, levarVinculados, excluidos])

  const escolhidos = new Set(value.map(v => `${v.tipo}:${v.id}`))
  const trocas = previa.filter(p => p.setor_id && !p.ja_no_setor)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Tipo do que adicionar">
        {TIPOS.map(t => (
          <button key={t.chave} type="button" role="tab" aria-selected={tipo === t.chave} onClick={() => { setTipo(t.chave); setBusca('') }}
            className={cn('rounded-full border px-2.5 py-1 text-xs transition',
              tipo === t.chave ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-300' : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800')}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="relative">
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800" onClick={() => setAberto(true)}>
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input value={busca} onChange={e => { setBusca(e.target.value); setAberto(true) }} onFocus={() => setAberto(true)}
            placeholder={`Buscar ${TIPOS.find(t => t.chave === tipo)!.label.toLowerCase()} para adicionar...`}
            className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder-slate-400 dark:text-slate-100" />
          {carregando && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" />}
        </div>
        {aberto && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setAberto(false)} />
            <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
              {opcoes.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">{carregando ? 'Buscando...' : 'Nada encontrado.'}</p>
              ) : opcoes.map(o => {
                const ja = escolhidos.has(`${tipo}:${o.id}`)
                const noSetor = Boolean(setorId) && o.setor_id === setorId
                return (
                  <button key={o.id} type="button" disabled={ja || noSetor}
                    onClick={() => { onChange([...value, { tipo, id: o.id, rotulo: o.rotulo, setor_nome: o.setor_nome }]); setBusca('') }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-700">
                    <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-900 dark:text-slate-100">{o.rotulo}</span>
                    <span className="shrink-0 text-xs text-slate-400">{noSetor ? 'já está neste setor' : ja ? 'adicionado' : o.setor_nome ? `hoje em ${o.setor_nome}` : 'sem setor'}</span>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Adicionados ao setor">
          {value.map(v => (
            <li key={`${v.tipo}:${v.id}`} className="flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 py-1 pl-3 pr-1.5 text-xs text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
              <span className="max-w-[14rem] truncate">{v.rotulo}</span>
              <button type="button" aria-label={`Remover ${v.rotulo}`} onClick={() => onChange(value.filter(x => !(x.tipo === v.tipo && x.id === v.id)))}
                className="rounded-full p-0.5 transition hover:bg-blue-200/60 dark:hover:bg-blue-900/50"><X className="h-3 w-3" /></button>
            </li>
          ))}
        </ul>
      )}

      {value.length > 0 && (
        <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={levarVinculados} onChange={e => onLevarVinculadosChange(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600" />
          <span>Levar também os equipamentos alocados aos colaboradores escolhidos (máquinas, notebooks, ramais).</span>
        </label>
      )}
      {value.some(v => v.tipo === 'colaboradores') && (
        <AlocarItem colaboradores={value.filter(v => v.tipo === 'colaboradores')} novas={novas} onChange={onNovasChange} />
      )}
      {liberadas.length > 0 && (
        <p className="flex items-start gap-2 rounded-lg bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
          <Unlink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Como só um lado muda de setor, {liberadas.length === 1 ? 'esta alocação será encerrada' : 'estas alocações serão encerradas'} (o item fica sem esse colaborador): {liberadas.slice(0, 4).map(l => `${l.colaborador_nome} ↔ ${l.item_rotulo}`).join(', ')}{liberadas.length > 4 ? ` e mais ${liberadas.length - 4}` : ''}.</span>
        </p>
      )}
      {trocas.length > 0 && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
          <ArrowRightLeft className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{trocas.length === 1 ? '1 registro está em outro setor e será movido' : `${trocas.length} registros estão em outros setores e serão movidos`}: {trocas.slice(0, 4).map(t => `${t.rotulo} (de ${t.setor_nome ?? 'outro setor'})`).join(', ')}{trocas.length > 4 ? ` e mais ${trocas.length - 4}` : ''}.</span>
        </p>
      )}
      {levarVinculados && equipamentos.length > 0 && (
        <div role="group" aria-label="Equipamentos que vão junto" className="space-y-1.5 rounded-lg bg-blue-500/10 p-2.5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-300"><Link2 className="h-3.5 w-3.5 shrink-0" />Equipamentos que vão junto (desmarque o que deve ficar)</p>
          {equipamentos.map(e => {
            const chave = `${e.tipo}:${e.id}`
            const marcado = !excluidos.includes(chave)
            return (
              <label key={chave} className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={marcado} onChange={() => onExcluidosChange(marcado ? [...excluidos, chave] : excluidos.filter(x => x !== chave))} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                <span className="min-w-0 flex-1 truncate">{e.rotulo}</span>
                <span className="shrink-0 text-slate-400">{SINGULAR[e.tipo] ?? e.tipo}{e.setor_nome ? ` · hoje em ${e.setor_nome}` : ''}</span>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}

const TIPOS_ALOCAVEIS = [
  { chave: 'maquinas', label: 'Máquina' },
  { chave: 'notebooks', label: 'Notebook' },
  { chave: 'ramais', label: 'Ramal' },
] as const

/** Liga um item a um dos colaboradores escolhidos. Só acrescenta a alocação: não muda o setor do item nem tira quem já está nele. */
function AlocarItem({ colaboradores, novas, onChange }: {
  colaboradores: MembroEscolhido[]
  novas: NovaAlocacaoEscolhida[]
  onChange: (valor: NovaAlocacaoEscolhida[]) => void
}) {
  const [colaboradorId, setColaboradorId] = useState(colaboradores[0]?.id ?? '')
  const [tipo, setTipo] = useState<NovaAlocacaoEscolhida['tipo']>('maquinas')
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(false)
  const [opcoes, setOpcoes] = useState<Opcao[]>([])
  const buscaDebounced = useDebounce(busca, 250)
  const colaborador = colaboradores.find(c => c.id === colaboradorId) ?? colaboradores[0]

  useEffect(() => {
    if (!aberto) return
    let cancelado = false
    fetch(`/api/setores/membros?tipo=${tipo}&search=${encodeURIComponent(buscaDebounced)}`)
      .then(r => (r.ok ? r.json() : { data: [] }))
      .then(j => { if (!cancelado) setOpcoes(j.data ?? []) })
    return () => { cancelado = true }
  }, [tipo, buscaDebounced, aberto])

  const campo = 'rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
  return (
    <div className="space-y-2 rounded-lg border border-dashed border-slate-300 p-3 dark:border-slate-700">
      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Alocar um item a um colaborador (opcional)</p>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Colaborador" value={colaborador?.id ?? ''} onChange={e => setColaboradorId(e.target.value)} className={`${campo} min-w-0 flex-1`}>
          {colaboradores.map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
        </select>
        <select aria-label="Tipo do item" value={tipo} onChange={e => { setTipo(e.target.value as NovaAlocacaoEscolhida['tipo']); setBusca('') }} className={campo}>
          {TIPOS_ALOCAVEIS.map(t => <option key={t.chave} value={t.chave}>{t.label}</option>)}
        </select>
      </div>
      <div className="relative">
        <input value={busca} onChange={e => { setBusca(e.target.value); setAberto(true) }} onFocus={() => setAberto(true)}
          placeholder="Buscar o item para alocar..." className={`${campo} w-full`} />
        {aberto && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setAberto(false)} />
            <div className="absolute bottom-full left-0 right-0 z-20 mb-1 max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
              {opcoes.length === 0 ? <p className="py-3 text-center text-xs text-slate-400">Nada encontrado.</p> : opcoes.map(o => (
                <button key={o.id} type="button" onClick={() => {
                  if (colaborador && !novas.some(n => n.colaborador_id === colaborador.id && n.tipo === tipo && n.item_id === o.id)) {
                    onChange([...novas, { colaborador_id: colaborador.id, colaborador_nome: colaborador.rotulo, tipo, item_id: o.id, item_rotulo: o.rotulo }])
                  }
                  setBusca(''); setAberto(false)
                }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition hover:bg-slate-50 dark:hover:bg-slate-700">
                  <span className="min-w-0 flex-1 truncate text-slate-900 dark:text-slate-100">{o.rotulo}</span>
                  <span className="shrink-0 text-xs text-slate-400">{o.setor_nome ? `fica em ${o.setor_nome}` : 'sem setor'}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {novas.length > 0 && (
        <ul className="space-y-1">
          {novas.map(n => (
            <li key={`${n.colaborador_id}:${n.tipo}:${n.item_id}`} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1 truncate">{n.item_rotulo} → {n.colaborador_nome}</span>
              <button type="button" aria-label={`Remover alocação de ${n.item_rotulo}`} onClick={() => onChange(novas.filter(x => x !== n))} className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"><X className="h-3 w-3" /></button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-400">Só acrescenta a alocação: os colaboradores que já usam o item continuam, e o setor do item não muda.</p>
    </div>
  )
}
