'use client'

import { useEffect, useRef } from 'react'
import useSWR from 'swr'
import type { PontoAtencao, RecursoPontosAtencao } from '@/lib/pontos-atencao'

/**
 * Ids atuais de cada ponto de atenção, por kind. O filtro do overview lê daqui na
 * hora de filtrar, então a tabela acompanha quando o ponto muda (sem reclicar).
 */
const idsPorKind = new Map<string, Set<string>>()

export function isAttentionKind(kind: string) {
  return kind.startsWith('attention:')
}

export function matchesAttention(kind: string, id: string) {
  return idsPorKind.get(kind)?.has(id) ?? false
}

/**
 * Pontos de atenção da página, calculados no servidor. Atualiza sozinho: a cada 20 s
 * (config global do SWR), ao voltar para a aba e sempre que a lista da página muda
 * (edição, exclusão, restauração, alteração de outra pessoa).
 */
export function usePontosAtencao(recurso: RecursoPontosAtencao, dataVersion?: unknown) {
  const { data, mutate, isLoading } = useSWR<{ data: PontoAtencao[] }>(`/api/pontos-atencao?recurso=${recurso}`)
  const pontos = data?.data
  for (const ponto of pontos ?? []) idsPorKind.set(ponto.kind, new Set(ponto.ids))

  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    void mutate()
  }, [dataVersion, mutate])

  return { pontos: pontos ?? [], loading: isLoading }
}
