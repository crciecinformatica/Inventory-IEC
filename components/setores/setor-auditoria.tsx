'use client'

import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { ArrowDownLeft, ArrowUpRight, History, Loader2, PencilLine, Settings2, X } from 'lucide-react'
import { AuditLogModal } from '@/components/modals/audit-log-modal'
import { TABELAS_OPCOES, type AuditLog } from '@/lib/audit-constants'
import { cn } from '@/lib/utils'

type Movimento = 'setor' | 'entrou' | 'saiu' | 'alterado'
type LogSetor = AuditLog & { movimento: Movimento; outro_setor_nome: string | null }

const MOVIMENTOS: Record<Movimento, { label: string; filtro: string; icon: typeof History; tom: string }> = {
  entrou: { label: 'Entrou no setor', filtro: 'Entradas', icon: ArrowDownLeft, tom: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' },
  saiu: { label: 'Saiu do setor', filtro: 'Saídas', icon: ArrowUpRight, tom: 'bg-rose-500/15 text-rose-600 dark:text-rose-300' },
  alterado: { label: 'Alterado no setor', filtro: 'Alterações', icon: PencilLine, tom: 'bg-blue-500/15 text-blue-600 dark:text-blue-300' },
  setor: { label: 'Cadastro do setor', filtro: 'Setor', icon: Settings2, tom: 'bg-violet-500/15 text-violet-600 dark:text-violet-300' },
}

function moduloLabel(tabela: string) {
  return TABELAS_OPCOES.find(opcao => opcao.value === tabela)?.label ?? tabela
}

function quando(data: string | null) {
  if (!data) return 'Sem data'
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(data))
}

const SINGULAR: Record<string, string> = {
  maquinas: 'Uma máquina', notebooks: 'Um notebook', aparelhos: 'Um aparelho', impressoras: 'Uma impressora',
  ramais: 'Um ramal', racks: 'Um rack', monitores: 'Um monitor', colaboradores: 'Um colaborador',
}

function titulo(log: LogSetor) {
  const alvo = log.registro_rotulo || SINGULAR[log.tabela] || `Registro de ${moduloLabel(log.tabela)}`
  if (log.movimento === 'entrou') {
    if (log.acao === 'CREATE') return `${alvo} cadastrado no setor`
    if (log.acao === 'ALOCAR') return `${alvo} alocado no setor`
    if (log.acao === 'RESTAURAR') return `${alvo} restaurado no setor`
    return `${alvo} entrou no setor${log.outro_setor_nome ? `, vindo de ${log.outro_setor_nome}` : ''}`
  }
  if (log.movimento === 'saiu') {
    if (log.acao === 'DELETE') return `${alvo} excluído`
    if (log.acao === 'DESALOCAR') return `${alvo} desalocado`
    return `${alvo} saiu do setor${log.outro_setor_nome ? `, foi para ${log.outro_setor_nome}` : ''}`
  }
  if (log.movimento === 'setor') {
    if (log.acao === 'LOTE') {
      const novos = (log.dados_novos ?? {}) as { operacao?: string; itens_desvinculados?: number }
      const n = novos.itens_desvinculados ?? 0
      return `Processo em lote: ${(novos.operacao ?? 'setor alterado').toLowerCase()}, ${n === 0 ? 'nenhum item vinculado' : `${n} ${n === 1 ? 'item desvinculado' : 'itens desvinculados'}`}`
    }
    if (log.acao === 'CREATE') return 'Setor criado'
    if (log.acao === 'DELETE') return 'Setor desativado'
    return 'Cadastro do setor alterado'
  }
  return `${alvo} alterado`
}

/** Linha do tempo de tudo que passou pelo setor (entradas, saídas, alterações). */
export function SetorAuditoria({ setor, onClose }: { setor: { id: string; nome: string }; onClose: () => void }) {
  const [logs, setLogs] = useState<LogSetor[] | null>(null)
  const [erro, setErro] = useState(false)
  const [filtro, setFiltro] = useState<Movimento | ''>('')
  const [aberto, setAberto] = useState<LogSetor | null>(null)

  useEffect(() => {
    let vivo = true
    fetch(`/api/setores/${setor.id}/auditoria`)
      .then(res => (res.ok ? res.json() : Promise.reject(res)))
      .then(json => { if (vivo) setLogs(json.data ?? []) })
      .catch(() => { if (vivo) setErro(true) })
    return () => { vivo = false }
  }, [setor.id])

  const contagem = useMemo(() => {
    const total: Record<Movimento, number> = { entrou: 0, saiu: 0, alterado: 0, setor: 0 }
    for (const log of logs ?? []) total[log.movimento]++
    return total
  }, [logs])
  const visiveis = (logs ?? []).filter(log => !filtro || log.movimento === filtro)

  return (
    <div className="flex max-h-[85vh] min-h-0 flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5 dark:border-slate-800">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Auditoria do setor</p>
          <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white">{setor.nome}</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Entradas, saídas e alterações de colaboradores e ativos neste setor.</p>
        </div>
        <button type="button" aria-label="Fechar" onClick={onClose} className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <button
          type="button"
          aria-pressed={!filtro}
          onClick={() => setFiltro('')}
          className={cn('rounded-lg px-3 py-1.5 text-xs font-semibold transition', !filtro ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800')}
        >
          Tudo <span className="ml-1 tabular-nums opacity-70">{logs?.length ?? 0}</span>
        </button>
        {(Object.keys(MOVIMENTOS) as Movimento[]).map(chave => (
          <button
            key={chave}
            type="button"
            aria-pressed={filtro === chave}
            disabled={!contagem[chave]}
            onClick={() => setFiltro(filtro === chave ? '' : chave)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40',
              filtro === chave ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            {MOVIMENTOS[chave].filtro} <span className="ml-1 tabular-nums opacity-70">{contagem[chave]}</span>
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 crc-scrollbar">
        {!logs && !erro && (
          <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando auditoria...</div>
        )}
        {erro && <p className="text-sm text-rose-500">Não foi possível carregar a auditoria do setor.</p>}
        {logs && visiveis.length === 0 && <p className="text-sm text-slate-500">Nenhum registro para este filtro.</p>}
        <ol className="space-y-2">
          {visiveis.map(log => {
            const meta = MOVIMENTOS[log.movimento]
            const Icon = meta.icon
            return (
              <li key={log.id}>
                <button
                  type="button"
                  onClick={() => setAberto(log)}
                  className="flex w-full min-w-0 items-start gap-3 rounded-lg border border-slate-200 p-3 text-left transition hover:border-blue-400 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-blue-500/60 dark:hover:bg-slate-800/50"
                >
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', meta.tom)}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo(log)}</span>
                    {log.descricao && <span className="mt-0.5 block break-words text-xs text-slate-500 dark:text-slate-400">{log.descricao}</span>}
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{moduloLabel(log.tabela)}</span>
                      <span>{quando(log.created_at)}</span>
                      {log.usuario_nome && <span>por {log.usuario_nome}</span>}
                      {log.aprovado_por_nome && <span>· aprovado por {log.aprovado_por_nome}</span>}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>

      <AnimatePresence>
        {aberto && <AuditLogModal key={aberto.id} log={aberto} onClose={() => setAberto(null)} />}
      </AnimatePresence>
    </div>
  )
}
