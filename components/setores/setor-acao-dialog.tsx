'use client'

import { useId, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { AlertTriangle, ArrowLeft, Check, Loader2, Trash2 } from 'lucide-react'
import { AnimatedDialogFrame } from '@/components/layout/motion-primitives'
import { cn } from '@/lib/utils'

export interface VinculosSetor {
  itens: Record<string, number>
  emprestimos: number
  monitores: number
  total: number
}

const NOMES: Array<[string, string, string]> = [
  ['colaboradores', 'colaborador', 'colaboradores'],
  ['maquinas', 'máquina', 'máquinas'],
  ['notebooks', 'notebook', 'notebooks'],
  ['aparelhos', 'aparelho', 'aparelhos'],
  ['impressoras', 'impressora', 'impressoras'],
  ['ramais', 'ramal', 'ramais'],
  ['racks', 'rack', 'racks'],
]

/** Compara o nome digitado sem diferenciar maiúsculas, acentos e espaços nas pontas. */
function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase('pt-BR')
}

/**
 * Confirmação em 2 etapas para excluir um setor:
 * 1. explica o que vai acontecer, com as contagens do que está vinculado;
 * 2. pede o nome do setor digitado para liberar o botão.
 */
export function SetorAcaoDialog({
  setor,
  vinculos,
  processando,
  onConfirmar,
  onCancelar,
}: {
  setor: { nome: string }
  vinculos: VinculosSetor | null
  processando: boolean
  onConfirmar: () => void
  onCancelar: () => void
}) {
  const [aberto, setAberto] = useState(true)
  const [etapa, setEtapa] = useState<1 | 2>(1)
  const [digitado, setDigitado] = useState('')
  const campoId = useId()
  const nomeConfere = normalizar(digitado) === normalizar(setor.nome)

  function cancelar() {
    if (processando) return
    setAberto(false)
    onCancelar()
  }

  const listaVinculos = vinculos
    ? [
        ...NOMES.filter(([chave]) => vinculos.itens[chave]).map(([chave, um, varios]) => {
          const n = vinculos.itens[chave]
          return `${n} ${n === 1 ? um : varios}`
        }),
        ...(vinculos.emprestimos ? [`${vinculos.emprestimos} ${vinculos.emprestimos === 1 ? 'notebook emprestado ao setor' : 'notebooks emprestados ao setor'}`] : []),
        ...(vinculos.monitores ? [`${vinculos.monitores} ${vinculos.monitores === 1 ? 'monitor alocado no setor' : 'monitores alocados no setor'}`] : []),
      ]
    : []

  const Icone = Trash2
  const tom = { fundo: 'bg-red-50 dark:bg-red-950', icone: 'text-red-600 dark:text-red-400', botao: 'bg-red-600 hover:bg-red-700', foco: 'focus:border-red-400 focus:ring-red-500/20' }

  return (
    <AnimatePresence>
      {aberto && (
        <AnimatedDialogFrame onClose={cancelar} zClassName="z-[60]" className="max-w-md rounded-xl border border-slate-100 p-6 dark:border-slate-800">
          <div className="mb-4 flex items-center gap-3">
            <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', tom.fundo)}>
              <Icone className={cn('h-5 w-5', tom.icone)} aria-hidden />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Excluir setor
              </h2>
              <p className="truncate text-sm font-medium text-slate-600 dark:text-slate-300" title={setor.nome}>{setor.nome}</p>
            </div>
            <span className="ml-auto shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              Etapa {etapa} de 2
            </span>
          </div>

          {etapa === 1 ? (
            <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
              <div>
                <p className="mb-1.5 font-semibold text-slate-900 dark:text-white">O que vai acontecer</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>O setor vai para a <strong>Lixeira</strong> e some de todas as listas, filtros e análises. O nome fica livre para um setor novo.</li>
                  <li>Restaurar pela Lixeira devolve o setor e religa só os itens que <strong>continuarem sem setor</strong>; quem ganhou outro setor fica onde está.</li>
                  <li>Tudo o que está ligado a ele fica <strong>sem setor</strong>. Nenhum item é excluído.</li>
                  <li>Notebook emprestado ao setor tem o empréstimo encerrado; monitor alocado no setor é desalocado.</li>
                  <li>A auditoria ganha <strong>um único registro</strong> &quot;Processo em lote&quot; com a lista do que saiu. O histórico antigo continua.</li>
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Ficam sem setor</p>
                {!vinculos ? (
                  <p className="flex items-center gap-2 text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Contando os itens vinculados...</p>
                ) : vinculos.total === 0 ? (
                  <p>Nenhum item está vinculado a este setor.</p>
                ) : (
                  <ul className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
                    {listaVinculos.map(linha => (
                      <li key={linha} className="tabular-nums text-slate-800 dark:text-slate-100">{linha}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <p className="flex items-start gap-2">
                <AlertTriangle className={cn('mt-0.5 h-4 w-4 shrink-0', tom.icone)} aria-hidden />
                <span>
                  Para confirmar, digite o nome do setor: <strong className="break-words text-slate-900 dark:text-white">{setor.nome}</strong>
                </span>
              </p>
              <label htmlFor={campoId} className="sr-only">Nome do setor</label>
              <input
                id={campoId}
                value={digitado}
                onChange={evento => setDigitado(evento.target.value)}
                onKeyDown={evento => { if (evento.key === 'Enter' && nomeConfere && !processando) onConfirmar() }}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                placeholder={setor.nome}
                className={cn('w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100', tom.foco)}
              />
              <p className={cn('flex items-center gap-1 text-xs', nomeConfere ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400')} aria-live="polite">
                {nomeConfere ? <><Check className="h-3.5 w-3.5" aria-hidden /> Nome confere.</> : 'O botão é liberado quando o nome confere.'}
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {etapa === 2 && (
              <button
                type="button"
                onClick={() => { setEtapa(1); setDigitado('') }}
                disabled={processando}
                className="mr-auto flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Voltar
              </button>
            )}
            <button
              type="button"
              onClick={cancelar}
              disabled={processando}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            {etapa === 1 ? (
              <button
                type="button"
                onClick={() => setEtapa(2)}
                disabled={!vinculos}
                className={cn('rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:opacity-60', tom.botao)}
              >
                Continuar
              </button>
            ) : (
              <button
                type="button"
                onClick={onConfirmar}
                disabled={!nomeConfere || processando}
                className={cn('flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-50', tom.botao)}
              >
                {processando && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                Excluir setor
              </button>
            )}
          </div>
        </AnimatedDialogFrame>
      )}
    </AnimatePresence>
  )
}
