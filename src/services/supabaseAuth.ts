import type { AuthChangeEvent, AuthResponse, Session, User } from '@supabase/supabase-js'
import { getSupabaseClient, supabaseConfig } from './supabase'

export interface AuthCredentials {
  email: string
  password: string
  name?: string
}

export function isSupabaseAuthAvailable(): boolean {
  return supabaseConfig.isConfigured
}

export async function getAuthSession(): Promise<Session | null> {
  if (!isSupabaseAuthAvailable()) return null
  const { data, error } = await getSupabaseClient().auth.getSession()
  if (error) throw new Error(error.message)
  return data.session
}

export async function signInWithPassword(credentials: AuthCredentials): Promise<AuthResponse> {
  return getSupabaseClient().auth.signInWithPassword({
    email: credentials.email.trim().toLowerCase(),
    password: credentials.password,
  })
}

export async function signUpWithPassword(credentials: AuthCredentials): Promise<AuthResponse> {
  return getSupabaseClient().auth.signUp({
    email: credentials.email.trim().toLowerCase(),
    password: credentials.password,
    options: credentials.name ? { data: { name: credentials.name.trim() } } : undefined,
  })
}

export async function resendSignupEmail(email: string): Promise<{ error: Error | null }> {
  const { error } = await getSupabaseClient().auth.resend({ type: 'signup', email: email.trim().toLowerCase() })
  return { error: error ? new Error(error.message) : null }
}

export async function requestPasswordReset(email: string): Promise<{ error: Error | null }> {
  const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim().toLowerCase())
  return { error: error ? new Error(error.message) : null }
}

export async function signOut(): Promise<{ error: Error | null }> {
  const { error } = await getSupabaseClient().auth.signOut()
  return { error: error ? new Error(error.message) : null }
}

export function subscribeToAuthChanges(callback: (event: AuthChangeEvent, session: Session | null) => void): { unsubscribe: () => void } {
  const { data } = getSupabaseClient().auth.onAuthStateChange(callback)
  return data.subscription
}

export function getAuthUser(session: Session | null): User | null {
  return session?.user ?? null
}
