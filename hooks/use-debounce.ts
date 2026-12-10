'use client'

import { useEffect, useState } from 'react'

/**
 * Devolve `value` só depois que ele parar de mudar por `delayMs`.
 *
 * Caixas de busca das listagens: o campo responde a cada tecla, mas a API só é
 * chamada quando a pessoa para de digitar (antes era uma requisição por tecla).
 * Mesma assinatura do `useDebounce` local de ramais/page.tsx.
 */
export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}
