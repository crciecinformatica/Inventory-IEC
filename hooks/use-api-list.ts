'use client'

import useSWR, { type SWRConfiguration } from 'swr'

/** Fetcher padrão do SWR: GET JSON, erro em status != 2xx. */
export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) {
    const error = new Error(`HTTP ${res.status}`) as Error & { status?: number }
    error.status = res.status
    throw error
  }
  return res.json() as Promise<T>
}

/** Configuração global (app/providers.tsx). */
export const swrConfig: SWRConfiguration = {
  fetcher: fetchJson,
  // Ao trocar página/busca/filtro, a tabela continua mostrando os dados
  // anteriores até a resposta nova chegar (a DataTable esmaece as linhas).
  keepPreviousData: true,
  // Voltar a uma tela já visitada mostra o cache na hora e atualiza em segundo plano.
  revalidateIfStale: true,
  // Ao voltar para a aba, e a cada 20 s com a aba visível, as listas abertas se
  // atualizam sozinhas: o que outra pessoa excluiu/editou aparece sem recarregar.
  revalidateOnFocus: true,
  focusThrottleInterval: 10000,
  refreshInterval: 20000,
  refreshWhenHidden: false,
  dedupingInterval: 2000,
  errorRetryCount: 2,
}

interface ListResponse<T> {
  data?: T[]
  total?: number
  totalPages?: number
}

const EMPTY: never[] = []

/**
 * Lista paginada de uma rota /api (formato { data, total, totalPages }).
 * `url` null não busca nada. `loading` só é true quando ainda não há resposta
 * para esta URL; revalidações em segundo plano não piscam a tela.
 */
export function useApiList<T>(url: string | null) {
  const { data, error, isLoading, mutate } = useSWR<ListResponse<T>>(url)
  if (error) console.error('[useApiList]', url, error)
  return {
    data: (data?.data ?? EMPTY) as T[],
    total: data?.total ?? 0,
    totalPages: data?.totalPages ?? 1,
    loading: isLoading,
    error,
    mutate,
  }
}
