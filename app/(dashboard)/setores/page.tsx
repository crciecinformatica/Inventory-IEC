'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { AnimatePresence } from 'motion/react'
import { AcessoRestrito } from '@/components/layout/acesso-restrito'
import { PageHeader } from '@/components/layout/page-header'
import {
  Search, Plus, Pencil, Trash2, Loader2, MapPin, History, ChevronLeft, ChevronRight,
  Users, Monitor, Laptop, Smartphone, Printer, Phone, Server,
} from 'lucide-react'
import { SetorMembros, type MembroEscolhido, type NovaAlocacaoEscolhida } from '@/components/setores/setor-membros'
import { SetorAuditoria } from '@/components/setores/setor-auditoria'
import { SetorAcaoDialog, type VinculosSetor } from '@/components/setores/setor-acao-dialog'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { AnimatedSheetFrame } from '@/components/layout/motion-primitives'
import { useDebounce } from '@/hooks/use-debounce'
import { useApiList } from '@/hooks/use-api-list'
import { usePermission } from '@/hooks/use-permission'
import { useFiltrosNaUrl } from '@/hooks/use-filtros-na-url'

interface Setor {
  id: string
  nome: string
  descricao: string | null
  ativo: boolean
  created_at: string | null
  _count?: {
    colaboradores: number
    maquinas: number
    notebooks: number
    aparelhos: number
    impressoras: number
    ramais: number
    racks: number
  }
}

const CONTAGENS = [
  { chave: 'colaboradores', label: 'Colaboradores', um: 'colaborador', curto: 'Colab.', cor: 'bg-blue-500/10 text-blue-600 dark:text-blue-300 ring-blue-500/20', icon: Users },
  { chave: 'maquinas', label: 'Máquinas', um: 'máquina', curto: 'Máq.', cor: 'bg-violet-500/10 text-violet-600 dark:text-violet-300 ring-violet-500/20', icon: Monitor },
  { chave: 'notebooks', label: 'Notebooks', um: 'notebook', curto: 'Note.', cor: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 ring-indigo-500/20', icon: Laptop },
  { chave: 'aparelhos', label: 'Aparelhos', um: 'aparelho', curto: 'Apar.', cor: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 ring-cyan-500/20', icon: Smartphone },
  { chave: 'impressoras', label: 'Impressoras', um: 'impressora', curto: 'Impr.', cor: 'bg-amber-500/10 text-amber-600 dark:text-amber-300 ring-amber-500/20', icon: Printer },
  { chave: 'ramais', label: 'Ramais', um: 'ramal', curto: 'Ramais', cor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 ring-emerald-500/20', icon: Phone },
  { chave: 'racks', label: 'Racks', um: 'rack', curto: 'Racks', cor: 'bg-rose-500/10 text-rose-600 dark:text-rose-300 ring-rose-500/20', icon: Server },
] as const

function SetorCard({ setor, onEditar, onAuditoria, onExcluir }: {
  setor: Setor
  onEditar: () => void
  onAuditoria: () => void
  onExcluir: () => void
}) {
  const c = setor._count
  const total = c ? CONTAGENS.reduce((soma, item) => soma + c[item.chave], 0) : 0
  return (
    <article className={cn(
      'relative flex min-w-0 flex-col rounded-xl border bg-white p-4 transition hover:border-blue-300 dark:bg-slate-900 dark:hover:border-blue-500/60',
      setor.ativo ? 'border-slate-200 dark:border-slate-800' : 'border-dashed border-slate-300 opacity-80 dark:border-slate-700',
    )}>
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-300">
          <MapPin className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 break-words text-xl font-bold leading-tight text-slate-900 dark:text-white" title={setor.nome}>
            <Link
              href={`/dashboard?setor_id=${setor.id}`}
              title={`Abrir o dashboard filtrado por ${setor.nome}`}
              className="rounded transition after:absolute after:inset-0 after:content-[''] hover:text-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:text-blue-300"
            >
              {setor.nome}
            </Link>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{total}</span> {total === 1 ? 'item vinculado' : 'itens vinculados'}
          </p>
        </div>
      </div>

      <p className={cn('mt-3 line-clamp-2 min-h-[2.5rem] text-sm', setor.descricao ? 'text-slate-600 dark:text-slate-300' : 'italic text-slate-400')}>
        {setor.descricao || 'Sem descrição'}
      </p>

      <div className="relative z-10 mt-3 grid grid-cols-4 gap-1.5">
        {CONTAGENS.map(item => {
          const Icon = item.icon
          const valor = c?.[item.chave] ?? 0
            const conteudo = (
              <>
                <Icon className="h-4 w-4" aria-hidden />
                <span className="mt-0.5 text-base font-bold leading-tight tabular-nums">{valor}</span>
                <span className="text-[10px] font-medium leading-tight opacity-80" aria-hidden>{item.curto}</span>
              </>
            )
            const base = 'flex min-h-[3.75rem] flex-col items-center justify-center rounded-lg px-1 py-1.5 ring-1 ring-inset'
            // Com itens: leva direto à lista já filtrada por este setor.
            return valor ? (
              <Link
                key={item.chave}
                href={`/${item.chave}?setor_id=${setor.id}`}
                title={`Ver ${valor} ${valor === 1 ? item.um : item.label.toLowerCase()} de ${setor.nome}`}
                aria-label={`${valor} ${valor === 1 ? item.um : item.label.toLowerCase()}: abrir lista filtrada por ${setor.nome}`}
                className={cn(base, item.cor, 'transition hover:brightness-110 hover:ring-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-95')}
              >
                {conteudo}
              </Link>
            ) : (
              <div
                key={item.chave}
                title={`Nenhum(a) ${item.label.toLowerCase()}`}
                aria-label={`0 ${item.label.toLowerCase()}`}
                className={cn(base, 'bg-slate-50 text-slate-400 opacity-60 ring-slate-200/60 dark:bg-slate-800/40 dark:ring-slate-700/40')}
              >
                {conteudo}
              </div>
            )
        })}
      </div>

      <div className="relative z-10 mt-4 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
        <button type="button" onClick={onEditar}
          className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 text-[11px] font-semibold transition border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
          <Pencil className="h-3.5 w-3.5" aria-hidden /> Editar
        </button>
        <button type="button" onClick={onAuditoria}
          className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 text-[11px] font-semibold transition border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
          <History className="h-3.5 w-3.5" aria-hidden /> Auditoria
        </button>
        <button type="button" onClick={onExcluir}
          className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 text-[11px] font-semibold transition border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40">
          <Trash2 className="h-3.5 w-3.5" aria-hidden /> Excluir
        </button>
      </div>
    </article>
  )
}

export default function SetoresPage() {
  const searchParams = useSearchParams()
  const [page, setPage]       = useState(() => Math.max(1, Number(searchParams.get('pagina')) || 1))
  const [searchInput, setSearch]   = useState(searchParams.get('busca') ?? '')
  // A API só é chamada quando a pessoa para de digitar (antes: uma requisição por tecla).
  const search = useDebounce(searchInput, 300)

  // Modal de criação/edição
  const [showForm, setShowForm]   = useState(false)
  const [editing, setEditing]     = useState<Setor | null>(null)
  const [formNome, setFormNome]   = useState('')
  const [formDesc, setFormDesc]   = useState('')
  const [formMembros, setFormMembros] = useState<MembroEscolhido[]>([])
  const [levarVinculados, setLevarVinculados] = useState(false)
  const [excluirVinculados, setExcluirVinculados] = useState<string[]>([])
  const [novasAlocacoes, setNovasAlocacoes] = useState<NovaAlocacaoEscolhida[]>([])
  const [saving, setSaving]       = useState(false)

  // Desativar / excluir: confirmação mostra o que será desvinculado
  const [confirmacao, setConfirmacao] = useState<{ setor: Setor; vinculos: VinculosSetor | null } | null>(null)
  const [processando, setProcessando] = useState(false)
  const [auditoria, setAuditoria]         = useState<Setor | null>(null)

  // Listagem via SWR (hooks/use-api-list): revisitar a tela mostra o cache na hora.
  // O link acompanha busca, status e página (copiar, recarregar e voltar mantêm o filtro).
  useFiltrosNaUrl({ busca: searchInput.trim() || null, pagina: page > 1 ? String(page) : null })
  const { isAdmin, isLoading: carregandoPerfil } = usePermission()
  const listUrl = useMemo(() => {
    if (!isAdmin) return null
    const params = new URLSearchParams({ page: String(page), limit: '30' })
    if (search) params.set('search', search)
    return `/api/setores?${params}`
  }, [page, search, isAdmin])
  const { data, total, totalPages, loading, mutate } = useApiList<Setor>(listUrl)
  function refresh() { void mutate() }

  function openCreate() {
    setEditing(null); setFormNome(''); setFormDesc(''); setFormMembros([]); setLevarVinculados(false); setExcluirVinculados([]); setNovasAlocacoes([]); setShowForm(true)
  }

  function openEdit(s: Setor) {
    setEditing(s); setFormNome(s.nome); setFormDesc(s.descricao || ''); setFormMembros([]); setLevarVinculados(false); setExcluirVinculados([]); setNovasAlocacoes([]); setShowForm(true)
  }

  async function abrirConfirmacao(setor: Setor) {
    setConfirmacao({ setor, vinculos: null })
    try {
      const res = await fetch(`/api/setores/${setor.id}`)
      if (!res.ok) throw new Error()
      const vinculos = (await res.json()) as VinculosSetor
      setConfirmacao(atual => (atual && atual.setor.id === setor.id ? { ...atual, vinculos } : atual))
    } catch {
      toast.error('Não foi possível contar os itens do setor.')
    }
  }

  async function salvar(setor: Setor | null, corpo: { nome: string; descricao: string | null; membros?: Record<string, string[]>; levar_vinculados?: boolean; excluir_vinculados?: string[]; novas_alocacoes?: Array<{ colaborador_id: string; tipo: string; item_id: string }> }) {
    const res = await fetch(setor ? `/api/setores/${setor.id}` : '/api/setores', {
      method: setor ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    })
    if (res.status === 409) throw new Error('Setor já cadastrado.')
    if (res.status === 400) throw new Error((await res.json().catch(() => ({}))).error || 'Dados inválidos.')
    if (!res.ok) throw new Error('Erro ao salvar.')
    return res.json() as Promise<{ desvinculados?: number; movidos?: number }>
  }

  async function handleSave() {
    if (!formNome.trim()) { toast.error('Nome é obrigatório'); return }
    setSaving(true)
    try {
      const membros: Record<string, string[]> = {}
      for (const m of formMembros) (membros[m.tipo] ??= []).push(m.id)
      const salvo = await salvar(editing, { nome: formNome.trim(), descricao: formDesc || null, membros, levar_vinculados: levarVinculados, excluir_vinculados: excluirVinculados, novas_alocacoes: novasAlocacoes.map(({ colaborador_id, tipo, item_id }) => ({ colaborador_id, tipo, item_id })) })
      const movidos = (salvo as { movidos?: number }).movidos ?? 0
      toast.success(`${editing ? 'Setor atualizado!' : 'Setor criado!'}${movidos ? ` ${movidos} registro${movidos === 1 ? '' : 's'} no setor.` : ''}`)
      setShowForm(false)
      refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar.')
    } finally {
      setSaving(false)
    }
  }

  async function confirmar() {
    if (!confirmacao) return
    const { setor } = confirmacao
    setProcessando(true)
    try {
      const res = await fetch(`/api/setores/${setor.id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Erro ao excluir.')
      const desvinculados: number = (await res.json()).desvinculados ?? 0
      toast.success(desvinculados
        ? `Setor "${setor.nome}" excluído. ${desvinculados} ${desvinculados === 1 ? 'item desvinculado' : 'itens desvinculados'}.`
        : `Setor "${setor.nome}" excluído.`)
      setConfirmacao(null)
      refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao processar.')
    } finally {
      setProcessando(false)
    }
  }

  const filters = (
    <>
      <div className="relative flex-1 min-w-[200px]">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input value={searchInput} onChange={e => { setSearch(e.target.value); setPage(1) }}
          placeholder="Buscar setor..." className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
      </div>
    </>
  )

  if (!isAdmin) {
    if (carregandoPerfil) return null
    return <AcessoRestrito recurso="os setores" />
  }

  return (
    <div className="p-4 md:p-6 max-w-screen-2xl mx-auto">
      <PageHeader title="Setores" total={total}>
        <button type="button" onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition">
          <Plus className="w-4 h-4" /> Novo setor
        </button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {filters}
      </div>

      {loading && data.length === 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-52 animate-pulse rounded-xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500 dark:border-slate-800">
          Nenhum setor encontrado.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {data.map(setor => (
            <SetorCard
              key={setor.id}
              setor={setor}
              onEditar={() => openEdit(setor)}
              onAuditoria={() => setAuditoria(setor)}
              onExcluir={() => abrirConfirmacao(setor)}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2 text-xs text-slate-500">
          <button type="button" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}
            className="rounded-lg border border-slate-200 p-1.5 transition hover:bg-white disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[60px] text-center">{page} / {totalPages}</span>
          <button type="button" aria-label="Próxima página" disabled={page >= totalPages} onClick={() => setPage(page + 1)}
            className="rounded-lg border border-slate-200 p-1.5 transition hover:bg-white disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <AnimatePresence initial={false}>
        {/* Modal de criação/edição */}
        {showForm && (
          <AnimatedSheetFrame key={editing ? `editar-setor-${editing.id}` : 'criar-setor'} onClose={() => setShowForm(false)}>
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editing ? `Editar: ${editing.nome}` : 'Novo Setor'}
              </h2>
              <button type="button" onClick={() => setShowForm(false)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <span className="text-lg leading-none">×</span>
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Nome *</label>
                <input value={formNome} onChange={e => setFormNome(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Ex: Informática" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Descrição</label>
                <textarea value={formDesc} onChange={e => setFormDesc(e.target.value)} rows={3}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Descrição opcional..." />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Colaboradores e itens do setor</label>
                <SetorMembros value={formMembros} onChange={setFormMembros} setorId={editing?.id ?? null} levarVinculados={levarVinculados} onLevarVinculadosChange={setLevarVinculados} excluidos={excluirVinculados} onExcluidosChange={setExcluirVinculados} novas={novasAlocacoes} onNovasChange={setNovasAlocacoes} />
                <p className="mt-1.5 text-xs text-slate-400">O que estiver em outro setor muda para este, junto com os itens e colaboradores ligados por alocação.</p>
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex gap-2">
              <button type="button" onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                Cancelar
              </button>
              <button type="button" onClick={handleSave} disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60 transition">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editing ? 'Salvar alterações' : 'Criar setor'}
              </button>
            </div>
          </AnimatedSheetFrame>
        )}

        {auditoria && (
          <AnimatedSheetFrame key={`auditoria-setor-${auditoria.id}`} onClose={() => setAuditoria(null)} className="max-w-2xl">
            <SetorAuditoria setor={auditoria} onClose={() => setAuditoria(null)} />
          </AnimatedSheetFrame>
        )}

        {confirmacao && (
          <SetorAcaoDialog
            key={`setor-${confirmacao.setor.id}`}
            setor={confirmacao.setor}
            vinculos={confirmacao.vinculos}
            processando={processando}
            onConfirmar={confirmar}
            onCancelar={() => setConfirmacao(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
