'use client'

import { useRef, useState } from 'react'
import { useSWRConfig } from 'swr'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/modals/confirm-dialog'
import { usePermission } from '@/hooks/use-permission'
import { cn } from '@/lib/utils'

/**
 * Botão "Excluir" (lixeira) — só aparece para admin/dev. Confirma antes, chama o
 * DELETE da rota (exclusão lógica: encerra alocações ativas, o registro fica no
 * banco e pode ser restaurado em Usuários › Lixeira) e revalida todas as listas
 * abertas (SWR), para o registro sumir na hora.
 */
export function ExcluirRegistroButton({
  endpoint,
  nome,
  tipo,
  onDeleted,
  className,
}: {
  /** Ex.: `/api/colaboradores/${id}` */
  endpoint: string
  /** Nome legível do registro, mostrado na confirmação. */
  nome: string
  /** Ex.: "colaborador" */
  tipo: string
  onDeleted?: () => void
  className?: string
}) {
  const { isAdmin } = usePermission()
  const { mutate } = useSWRConfig()
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)
  const busyRef = useRef(false)

  if (!isAdmin) return null

  async function excluir(justificativa?: string) {
    if (busyRef.current) return
    busyRef.current = true
    setLoading(true)
    try {
      const res = await fetch(endpoint, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ justificativa }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || `Erro ao excluir ${tipo}.`)
      }
      toast.success(`${tipo[0].toUpperCase()}${tipo.slice(1)} enviado para a lixeira.`)
      setConfirming(false)
      // Fecha a tela do registro ANTES de revalidar: senão ela mesma busca o registro
      // excluído de novo e mostra "Não encontrado".
      onDeleted?.()
      await mutate(key => typeof key === 'string' && key.startsWith('/api/') && !key.startsWith(endpoint), undefined, { revalidate: true })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Erro ao excluir ${tipo}.`)
    } finally {
      busyRef.current = false
      setLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={event => { event.preventDefault(); setConfirming(true) }}
        title={`Excluir ${tipo} (vai para a lixeira)`}
        aria-label={`Excluir ${tipo}`}
        className={cn(
          'flex items-center justify-center rounded-lg border border-red-200 px-2.5 py-2 text-red-600 transition hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950',
          className,
        )}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
      {confirming && (
        <ConfirmDialog
          title={`Excluir ${tipo}`}
          description={`"${nome}" some do inventário e as alocações ativas são encerradas. O registro fica guardado na lixeira e pode ser restaurado por um administrador.`}
          confirmLabel="Mover para a lixeira"
          requireReason
          onConfirm={excluir}
          onCancel={() => setConfirming(false)}
          loading={loading}
        />
      )}
    </>
  )
}
