import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

function getConfigurationError(): string | null {
  if (!supabaseUrl && !supabasePublishableKey) {
    return 'Supabase não configurado: defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.'
  }

  if (!supabaseUrl) {
    return 'Supabase não configurado: VITE_SUPABASE_URL não foi definida.'
  }

  if (!supabasePublishableKey) {
    return 'Supabase não configurado: VITE_SUPABASE_PUBLISHABLE_KEY não foi definida.'
  }

  try {
    new URL(supabaseUrl)
  } catch {
    return 'Supabase não configurado: VITE_SUPABASE_URL não contém uma URL válida.'
  }

  return null
}

const configurationError = getConfigurationError()

export const supabaseConfig = {
  url: supabaseUrl || null,
  publishableKey: supabasePublishableKey || null,
  isConfigured: configurationError === null,
  error: configurationError,
} as const

export const supabase: SupabaseClient | null = configurationError
  ? null
  : createClient(supabaseUrl, supabasePublishableKey)

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(supabaseConfig.error ?? 'Cliente Supabase indisponível.')
  }
  return supabase
}

export function translateSupabaseError(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  if (/schema cache|relation .* does not exist|could not find the table/i.test(message)) return 'Não conseguimos carregar os dados da sua empresa neste ambiente.'
  if (/failed to fetch|network|timeout/i.test(message)) return 'Não foi possível conectar ao serviço de dados. Tente novamente.'
  if (/JWT|expired|invalid token|not authenticated/i.test(message)) return 'Sua sessão expirou. Entre novamente.'
  return 'Não foi possível concluir a operação agora.'
}
