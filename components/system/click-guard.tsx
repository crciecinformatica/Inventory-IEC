'use client'

import { useEffect } from 'react'

/** Intervalo mínimo entre dois cliques no MESMO controle. */
const REPEAT_WINDOW_MS = 350
const CONTROL_SELECTOR = [
  'button',
  'a[href]',
  '[role="button"]',
  '[role="tab"]',
  '[role="option"]',
  '[role="menuitem"]',
  '[role="switch"]',
  '[role="checkbox"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="submit"]',
  'summary',
].join(',')

/**
 * Proteção contra spam de cliques no app inteiro: um segundo clique no mesmo botão,
 * link, aba ou seleção em menos de 350 ms é descartado antes de chegar ao React.
 * Cliques em controles diferentes passam normalmente. Para um controle que precisa
 * de cliques repetidos rápidos, marque-o com data-allow-repeat.
 */
export function ClickGuard() {
  useEffect(() => {
    const lastClick = new WeakMap<Element, number>()

    function onClick(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target : null
      const control = target?.closest(CONTROL_SELECTOR)
      if (!control || control.closest('[data-allow-repeat]')) return
      const now = event.timeStamp || performance.now()
      const last = lastClick.get(control)
      if (last !== undefined && now - last < REPEAT_WINDOW_MS) {
        event.preventDefault()
        event.stopImmediatePropagation()
        return
      }
      lastClick.set(control, now)
    }

    // Captura no window: roda antes dos handlers do React (que ficam na raiz do app).
    window.addEventListener('click', onClick, true)
    return () => window.removeEventListener('click', onClick, true)
  }, [])

  return null
}
