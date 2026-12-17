'use client'

import { useEffect } from 'react'

const MARCA = 'data-titulo-auto'

function estaCortado(el: HTMLElement) {
  const estilo = window.getComputedStyle(el)
  const reticencias = estilo.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1
  const linhas = Number.parseInt(estilo.getPropertyValue('-webkit-line-clamp'), 10)
  const cortadoEmLinhas = Number.isFinite(linhas) && linhas > 0 && el.scrollHeight > el.clientHeight + 1
  return reticencias || cortadoEmLinhas
}

/**
 * No computador, texto cortado com "..." mostra o texto inteiro na dica do navegador (a de sempre do Windows) ao
 * passar o mouse. Vale para qualquer elemento da tela: só acrescenta `title` quando o texto está mesmo cortado e
 * nunca troca um `title` que a tela já tenha.
 */
export function TituloEmTextosCortados() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return

    function aoPassarMouse(evento: MouseEvent) {
      let el = evento.target instanceof HTMLElement ? evento.target : null
      for (let nivel = 0; el && nivel < 4 && el !== document.body; nivel += 1, el = el.parentElement) {
        const nosso = el.hasAttribute(MARCA)
        if (el.title && !nosso) return // a tela já definiu a própria dica
        if (estaCortado(el)) {
          const texto = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim()
          if (texto) { el.title = texto; el.setAttribute(MARCA, '') }
          return
        }
        if (nosso) { el.removeAttribute('title'); el.removeAttribute(MARCA) }
      }
    }

    document.addEventListener('mouseover', aoPassarMouse, true)
    return () => document.removeEventListener('mouseover', aoPassarMouse, true)
  }, [])

  return null
}
