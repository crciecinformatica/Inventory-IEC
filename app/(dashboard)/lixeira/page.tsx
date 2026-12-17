'use client'

import { useMemo, useRef, useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { useSession } from 'next-auth/react'
import { type ColumnDef } from '@tanstack/react-table'
import { RotateCcw, Loader2, Users, Monitor, MonitorCheck, Laptop, Smartphone, Phone, Printer, Server, Building2, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable } from '@/components/tables/data-table'
import { AcessoRestrito } from '@/components/layout/acesso-restrito'
import { PageHeader } from '@/components/layout/page-header'
import { usePermission } from '@/hooks/use-permission'
import { TABELAS_OPCOES } from '@/lib/audit-constants'

interface ItemLixeira {
  tabela: string
  tabela_label: string
  id: string
  rotulo: string
  excluido_em: string | null
  excluido_por: string | null
  justificativa: string | null
}

// Mesmo ícone e cor de cada tipo no resto do inventário (sidebar e alocações).
const TIPO_VISUAL: Record<string, { icon: LucideIcon; className: string }> = {
  colaboradores: { icon: Users, className: 'text-sky-600 dark:text-sky-300' },
  maquinas: { icon: Monitor, className: 'text-blue-600 dark:text-blue-400' },
  monitores: { icon: MonitorCheck, className: 'text-indigo-600 dark:text-indigo-300' },
  notebooks: { icon: Laptop, className: 'text-violet-600 dark:text-violet-400' },
  aparelhos: { icon: Smartphone, className: 'text-cyan-600 dark:text-cyan-400' },
  ramais: { icon: Phone, className: 'text-emerald-600 dark:text-emerald-400' },
  impressoras: { icon: Printer, className: 'text-amber-600 dark:text-amber-300' },
  racks: { icon: Server, className: 'text-slate-600 dark:text-slate-300' },
  setores: { icon: Building2, className: 'text-blue-600 dark:text-blue-300' },
}

const TABELAS_LIXEIRA = ['colaboradores', 'maquinas', 'notebooks', 'aparelhos', 'ramais', 'impressoras', 'racks', 'monitores', 'setores']

function formatDateTime(value: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Lixeira do inventário: só admin/dev. Lista o que foi excluído e restaura. */
export default function LixeiraPage() {
  const { isAdmin } = usePermission()
  const { status } = useSession()
  const { mutate: mutateGlobal } = useSWRConfig()
  const [tabela, setTabela] = useState('')
  const [restoring, setRestoring] = useState<string | null>(null)
  const restoringRef = useRef(false)
  const url = isAdmin ? `/api/admin/lixeira${tabela ? `?tabela=${tabela}` : ''}` : null
  const { data, isLoading, mutate } = useSWR<{ data: ItemLixeira[]; total: number }>(url)
  const itens = data?.data ?? []

  async function restaurar(item: ItemLixeira) {
    if (restoringRef.current) return
    restoringRef.current = true
    setRestoring(item.id)
    try {
      const res = await fetch('/api/admin/lixeira', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tabela: item.tabela, id: item.id }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Erro ao restaurar.')
      }
      const resultado = await res.json() as { alocacoesRestauradas: number; emprestimosRestaurados: number; itensReligados?: number; ignorados: string[] }
      const refeito = resultado.alocacoesRestauradas + resultado.emprestimosRestaurados
      toast.success(`"${item.rotulo}" restaurado.`, {
        description: [
          resultado.itensReligados !== undefined ? `${resultado.itensReligados} item(ns) voltaram para o setor.` : '',
          refeito > 0 ? `${refeito} alocação(ões)/empréstimo(s) refeito(s).` : '',
          resultado.ignorados.length > 0 ? `Não refeito: ${resultado.ignorados.join('; ')}.` : '',
        ].filter(Boolean).join(' ') || undefined,
      })
      await mutate()
      await mutateGlobal(key => typeof key === 'string' && key.startsWith('/api/') && !key.startsWith('/api/admin/lixeira'), undefined, { revalidate: true })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao restaurar.')
    } finally {
      restoringRef.current = false
      setRestoring(null)
    }
  }

  const columns = useMemo<ColumnDef<ItemLixeira>[]>(() => [
    {
      accessorKey: 'rotulo',
      header: 'Registro',
      cell: ({ row }) => {
        const visual = TIPO_VISUAL[row.original.tabela] ?? TIPO_VISUAL.racks
        const Icon = visual.icon
        return (
          <div className="flex min-w-0 items-center gap-3">
            <Icon className={`h-5 w-5 shrink-0 ${visual.className}`} />
            <div className="min-w-0">
              <p className="truncate font-medium text-slate-900 dark:text-white">{row.original.rotulo}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{row.original.tabela_label}</p>
            </div>
          </div>
        )
      },
    },
    {
      accessorKey: 'justificativa',
      header: 'Justificativa',
      cell: ({ row }) => (
        <p className="line-clamp-2 max-w-xs text-sm text-slate-600 dark:text-slate-300" title={row.original.justificativa ?? undefined}>
          {row.original.justificativa || <span className="text-slate-400">—</span>}
        </p>
      ),
    },
    { accessorKey: 'excluido_em', header: 'Excluído em', cell: ({ row }) => <span className="tabular-nums">{formatDateTime(row.original.excluido_em)}</span> },
    { accessorKey: 'excluido_por', header: 'Excluído por', cell: ({ row }) => row.original.excluido_por || '—' },
    {
      id: 'acoes',
      header: '',
      cell: ({ row }) => (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={event => { event.stopPropagation(); restaurar(row.original) }}
            disabled={restoring !== null}
            className="flex items-center gap-1.5 rounded-lg border border-cyan-200 px-3 py-1.5 text-xs font-medium text-cyan-700 transition hover:bg-cyan-50 disabled:opacity-60 dark:border-cyan-900 dark:text-cyan-300 dark:hover:bg-cyan-950"
          >
            {restoring === row.original.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
            Restaurar
          </button>
        </div>
      ),
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [restoring])

  if (!isAdmin && status !== 'loading') {
    return <AcessoRestrito recurso="a lixeira" />
  }

  return (
    <div className="mx-auto max-w-screen-2xl p-4 md:p-6">
      <PageHeader
        title="Lixeira"
        description="Registros excluídos somem do inventário, mas ficam guardados aqui. Restaurar devolve o registro como estava, com as alocações e empréstimos encerrados na exclusão."
        total={data?.total}
      />
      <DataTable
        columns={columns}
        data={itens}
        total={itens.length}
        page={1}
        totalPages={1}
        onPageChange={() => {}}
        isLoading={isLoading}
        filters={
          <select value={tabela} onChange={event => setTabela(event.target.value)} className="crc-select w-auto min-w-44">
            <option value="">Todos os tipos</option>
            {TABELAS_OPCOES.filter(opcao => TABELAS_LIXEIRA.includes(opcao.value)).map(opcao => (
              <option key={opcao.value} value={opcao.value}>{opcao.label}</option>
            ))}
          </select>
        }
      />
    </div>
  )
}
