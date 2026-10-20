import { useMemo, useSyncExternalStore } from 'react'

// Roteador mínimo baseado em hash (#/pedidos?status=novo). Suficiente para esta versão
// e não depende do servidor para resolver rotas.

export interface Route {
  path: string
  params: URLSearchParams
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

function getHash(): string {
  return window.location.hash
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '')
  const [path, query = ''] = raw.split('?')
  return { path: path || '/', params: new URLSearchParams(query) }
}

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  const target = `#${to}`
  if (window.location.hash === target) return
  if (options.replace) {
    window.history.replaceState(null, '', target)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else {
    window.location.hash = to
  }
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getHash, () => '')
  return useMemo(() => parseHash(hash), [hash])
}
