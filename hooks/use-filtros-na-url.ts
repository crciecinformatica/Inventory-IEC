'use client'

import { useEffect } from 'react'

/**
 * Mantém filtros da tela no endereço (?setor_id=...&localidade_id=...), para o
 * link refletir o que está filtrado e poder ser copiado, recarregado ou voltado.
 *
 * - valor vazio/null remove o parâmetro;
 * - os demais parâmetros (ex.: `inspect`) ficam como estão;
 * - usa replaceState: não empilha histórico a cada clique nem refaz a rota.
 */
export function useFiltrosNaUrl(filtros: Record<string, string | null | undefined>) {
  // Chave estável: um objeto novo a cada render não dispara o efeito.
  const chave = JSON.stringify(filtros)

  useEffect(() => {
    const valores = JSON.parse(chave) as Record<string, string | null | undefined>
    const url = new URL(window.location.href)
    for (const [nome, valor] of Object.entries(valores)) {
      if (valor) url.searchParams.set(nome, valor)
      else url.searchParams.delete(nome)
    }
    const novo = `${url.pathname}${url.search}${url.hash}`
    const atual = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (novo !== atual) window.history.replaceState(window.history.state, '', novo)
  }, [chave])
}
