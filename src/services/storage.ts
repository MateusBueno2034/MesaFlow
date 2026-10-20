// Acesso seguro ao armazenamento local. Todas as operações toleram navegadores
// sem localStorage (modo privado, cota excedida etc.).
//
// Os dados da empresa do usuário e os da demonstração ficam em chaves DIFERENTES
// e nunca são gravados um sobre o outro.

export const STORAGE_KEYS = {
  /** Dados reais cadastrados pelo usuário. */
  workspace: 'mesaflow:v2:workspace',
  /** Empresa fictícia de demonstração. */
  demo: 'mesaflow:v2:demo',
  session: 'mesaflow:v2:session',
  /** Versão anterior (v1): mantida intacta como cópia de segurança, nunca é apagada pelo app. */
  legacyData: 'mesaflow:v1:data',
  legacyNoticeDismissed: 'mesaflow:v2:legacy-notice-dismissed',
  sidebarCollapsed: 'mesaflow:v1:sidebar-collapsed',
  notificationsSeen: 'mesaflow:v1:notifications-seen',
} as const

export function isStorageAvailable(): boolean {
  try {
    const probe = '__mesaflow_probe__'
    window.localStorage.setItem(probe, '1')
    window.localStorage.removeItem(probe)
    return true
  } catch {
    return false
  }
}

export function readText(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Lê e interpreta um valor JSON. Retorna null se a chave não existir, o acesso falhar ou o JSON for inválido. */
export function readJSON<T>(key: string): T | null {
  const raw = readText(key)
  if (raw === null) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function writeJSON(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Sem armazenamento disponível: nada a remover.
  }
}

/** Copia o conteúdo bruto de uma chave para uma chave de backup com data. Retorna o nome do backup. */
export function backupKey(key: string, now: number): string | null {
  const raw = readText(key)
  if (raw === null) return null
  const target = `${key}:backup:${new Date(now).toISOString()}`
  try {
    window.localStorage.setItem(target, raw)
    return target
  } catch {
    return null
  }
}

/** Oferece um arquivo para download no navegador (cópia de segurança). */
export function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
