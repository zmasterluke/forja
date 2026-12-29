import { signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'

/** Rotas no hash, só com letras, números e hifens: #tela ou #tela--parametro. */
const read = () => { const [name, param = ''] = location.hash.slice(1).split('--'); return { name: name || 'inicio', param } }
export const route = signal(read())
export const sheet = signal<(() => ComponentChildren) | null>(null)
export const lastTab = signal('inicio')

let closing: Promise<void> | null = null
let done: (() => void) | null = null
const settle = () => { done?.(); done = null; closing = null }

addEventListener('popstate', () => { if (closing) { settle(); return } if (sheet.value) sheet.value = null })
addEventListener('hashchange', () => { route.value = read(); if (sheet.value) sheet.value = null; scrollTo(0, 0) })

/** Abre um painel e cria uma entrada no histórico, para o botão voltar do Android fechá-lo. */
export const openSheet = async (render: () => ComponentChildren) => {
  await closing
  if (!sheet.value) history.pushState({ sheet: 1 }, '')
  sheet.value = render
}
export const closeSheet = (): Promise<void> => {
  if (!sheet.value) return closing ?? Promise.resolve()
  sheet.value = null
  closing = new Promise((r) => { done = r; history.back(); setTimeout(settle, 400) })
  return closing
}
export const href = (name: string, param = '') => `#${name}${param ? `--${param}` : ''}`
export const go = async (name: string, param = '', replace = false) => {
  await closing
  const to = href(name, param)
  if (sheet.value) { sheet.value = null; replace = true }
  if (location.hash === to) { route.value = read(); return }
  if (replace) location.replace(to); else location.hash = to
}
export const back = async (fallback = 'inicio') => { await closing; if (history.length > 1 && route.value.name !== 'inicio') history.back(); else await go(fallback) }
