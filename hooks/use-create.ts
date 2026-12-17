import { useState } from 'react'
import { toast } from 'sonner'
import {
  useSolicitacaoInventarioConfirm,
  useSolicitacaoInventarioPerfil,
} from '@/components/solicitacoes-inventario/solicitacao-confirm-provider'
import { updatePedidoMaloteAfterSubmit, withPedidoMaloteContext } from '@/lib/solicitacoes-inventario-client'

const REQUESTABLE_ENTITIES = new Set([
  'maquinas',
  'notebooks',
  'aparelhos',
  'impressoras',
  'ramais',
  'racks',
  'colaboradores',
  'alocacoes_maquinas',
  'alocacoes_notebooks',
  'alocacoes_aparelhos',
  'alocacoes_ramais',
])

export function useCreate(entity: string, onSuccess?: () => void) {
  const [saving, setSaving] = useState(false)
  const confirmSolicitacao = useSolicitacaoInventarioConfirm()
  const perfil = useSolicitacaoInventarioPerfil()

  /**
   * `alocacaoInicial`: colaboradores escolhidos no formulário de criação (um ou vários). Admin cria e aloca na hora (o modal chama a API de
   * alocação); para quem pede, vai dentro do mesmo pedido e é aplicado quando o pedido é aprovado.
   */
  async function criar(data: Record<string, any>, alocacaoInicial?: { colaboradores_ids: string[]; whatsapp?: boolean } | null) {
    setSaving(true)
    try {
      if (perfil === 'viewer' && REQUESTABLE_ENTITIES.has(entity)) {
        const solicitacao = await confirmSolicitacao()
        if (!solicitacao.confirmed) return null

        const res = await fetch('/api/solicitacoes-inventario', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(withPedidoMaloteContext({
            tipo_recurso: entity,
            acao: entity.startsWith('alocacoes_') ? 'ALLOCATE' : 'CREATE',
            dados_propostos: alocacaoInicial?.colaboradores_ids?.length
              ? { ...data, alocar_colaboradores_ids: alocacaoInicial.colaboradores_ids, ...(alocacaoInicial.whatsapp !== undefined ? { alocar_whatsapp: alocacaoInicial.whatsapp } : {}) }
              : data,
            comentario: solicitacao.comentario,
          })),
        })
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.error || 'Erro ao criar solicitação')
        }
        const pedido = await res.json()
        updatePedidoMaloteAfterSubmit(solicitacao.adicionarMaisPedidos, pedido)
        toast.success(solicitacao.adicionarMaisPedidos ? 'Solicitação enviada. Malote ativo para o próximo pedido.' : 'Solicitação enviada para aprovação.')
        onSuccess?.()
        return { __solicitacaoInventario: true, solicitacao: pedido }
      }

      const res = await fetch(`/api/${entity}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Erro ao criar')
      }
      toast.success('Registro criado com sucesso!')
      onSuccess?.()
      return await res.json()
    } catch (e: any) {
      toast.error(e.message || 'Erro ao criar. Tente novamente.')
      return null
    } finally {
      setSaving(false)
    }
  }

  // `create` fica com um único parâmetro: formulários passam direto ao handleSubmit (que manda o evento como 2º argumento).
  async function create(data: Record<string, any>) {
    return criar(data, null)
  }

  return { create, createComAlocacao: criar, saving }
}
