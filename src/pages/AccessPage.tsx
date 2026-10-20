import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, Building2, ChevronRight, FlaskConical, Plus } from 'lucide-react'
import { pluralize } from '@/lib/format'
import { ROLE_LABELS } from '@/lib/labels'
import { usePersistentState } from '@/lib/hooks'
import { navigate } from '@/lib/router'
import { getAccessibleCompanies, getCurrentUser } from '@/services/auth'
import { STORAGE_KEYS } from '@/services/storage'
import { useAppStore } from '@/services/store'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Feedback'
import { Field, Input } from '@/components/ui/Form'
import { Logo } from '@/components/layout/Logo'
import { useToast } from '@/components/ui/Toast'
import { requestPasswordReset, resendSignupEmail, signInWithPassword, signUpWithPassword } from '@/services/supabaseAuth'

// Tela de acesso. NÃO é um login seguro: não há senha nem verificação de identidade.
// As empresas listadas vêm dos vínculos (Membership) da pessoa atual, nunca de uma lista livre.

export function AccessShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-white">
      <aside className="hidden w-[38%] max-w-md flex-col justify-between bg-brand-950 p-10 text-white lg:flex">
        <Logo inverted />
        <div>
          <h1 className="text-2xl font-semibold leading-snug tracking-tight">Pedidos e cardápio do seu estabelecimento, em um só lugar.</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-white/60">Feito para restaurantes, lanchonetes e cafeterias.</p>
        </div>
        <p className="text-xs text-white/40">MesaFlow · gestão de pedidos e produtos</p>
      </aside>
      <main className="flex flex-1 items-start justify-center overflow-y-auto px-5 py-8 sm:items-center sm:px-8 sm:py-12">
        <div className="w-full max-w-md animate-rise-in">
          <Logo className="mb-8 lg:hidden" />
          {children}
        </div>
      </main>
    </div>
  )
}

export function AccessPage({ authenticated = false, inviteMessage, onCreateCompany }: { authenticated?: boolean; inviteMessage?: string | null; onCreateCompany: () => void }) {
  const { workspace, createLocalUser, enterCompany, startDemo, legacyPresent, downloadLegacyData, supabaseConfigured, signOut } = useAppStore()
  const { notify } = useToast()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [legacyDismissed, setLegacyDismissed] = usePersistentState<boolean>(STORAGE_KEYS.legacyNoticeDismissed, false)

  const user = getCurrentUser(workspace)
  const companies = user ? getAccessibleCompanies(workspace, user.id) : []

  const handleProfile = (event: FormEvent) => {
    event.preventDefault()
    const result = createLocalUser(name)
    setError(result.ok ? null : result.error)
  }

  const open = (companyId: string) => {
    const result = enterCompany(companyId)
    if (!result.ok) return notify({ title: 'Não foi possível entrar', description: result.error, tone: 'error' })
    navigate('/inicio', { replace: true })
  }

  const openDemo = () => {
    const result = startDemo()
    if (!result.ok) return notify({ title: 'Não foi possível abrir a demonstração', description: result.error, tone: 'error' })
    navigate('/inicio', { replace: true })
  }

  if (supabaseConfigured) {
    return <RemoteAccess authenticated={authenticated} inviteMessage={inviteMessage} onCreateCompany={onCreateCompany} onDemo={openDemo} onSignOut={signOut} />
  }

  return (
    <AccessShell>
      <h2 className="text-2xl font-semibold tracking-tight text-stone-900">{user ? `Olá, ${user.name.split(' ')[0]}` : 'Bem-vindo ao MesaFlow'}</h2>

      <div className="mt-6">
        {!user ? (
          <form onSubmit={handleProfile} noValidate className="space-y-4">
            <Field label="Como você se chama?" htmlFor="profile-name" required error={error ?? undefined} hint="Seu nome aparece nos pedidos que você registrar.">
              <Input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} invalid={!!error} placeholder="Ex.: Ana Souza" autoComplete="name" autoFocus />
            </Field>
            <Button type="submit" variant="primary" size="lg" className="w-full" iconRight={ArrowRight}>Continuar</Button>
          </form>
        ) : companies.length === 0 ? (
          <div className="rounded-xl border border-stone-200 p-5">
            <p className="text-sm font-medium text-stone-900">Você ainda não tem uma empresa cadastrada.</p>
            <p className="mt-1 text-[13px] text-stone-500">Leva cerca de um minuto: nome da empresa, primeira unidade e, se quiser, alguns produtos.</p>
            <Button variant="primary" size="lg" icon={Plus} className="mt-4 w-full" onClick={onCreateCompany}>Cadastrar minha empresa</Button>
          </div>
        ) : (
          <div>
            <p className="mb-2 text-sm font-medium text-stone-700">Suas empresas</p>
            <ul className="space-y-2">
              {companies.map(({ company, membership }) => (
                <li key={company.id}>
                  <button type="button" onClick={() => open(company.id)} className="flex w-full items-center gap-3 rounded-xl border border-stone-200 p-3.5 text-left transition-colors hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                      <Building2 size={18} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-stone-900">{company.name}</span>
                      <span className="block text-xs text-stone-500">{ROLE_LABELS[membership.role]} · {pluralize(membership.unitIds.length, 'unidade', 'unidades')}</span>
                    </span>
                    <ChevronRight size={18} className="text-stone-400" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="ghost" size="sm" icon={Plus} className="mt-2" onClick={onCreateCompany}>Cadastrar outra empresa</Button>
          </div>
        )}
      </div>

      <div className="mt-8 border-t border-stone-100 pt-6">
        <p className="flex items-center gap-2 text-sm font-medium text-stone-900">
          <FlaskConical size={16} className="text-amber-600" aria-hidden />
          Quer conhecer antes?
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-stone-500">Abra uma empresa fictícia com pedidos de exemplo. Ela fica separada dos seus dados e nada do que você fizer nela afeta a sua empresa.</p>
        <Button className="mt-3" onClick={openDemo}>Abrir demonstração</Button>
      </div>

      {legacyPresent && !legacyDismissed ? (
        <Notice title="Dados da versão anterior" className="mt-6">
          <p>Na versão anterior, o sistema abria a Casa Aurora, que era uma empresa fictícia. Ela foi movida para a demonstração, com as alterações que você fez. O arquivo original continua guardado neste navegador e não foi apagado.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={downloadLegacyData}>Baixar cópia original</Button>
            <Button size="sm" variant="ghost" onClick={() => setLegacyDismissed(true)}>Entendi</Button>
          </div>
        </Notice>
      ) : null}
    </AccessShell>
  )
}

function RemoteAccess({ authenticated, inviteMessage, onCreateCompany, onDemo, onSignOut }: { authenticated: boolean; inviteMessage?: string | null; onCreateCompany: () => void; onDemo: () => void; onSignOut: () => void }) {
  if (authenticated) {
    return (
      <AccessShell>
        {inviteMessage ? <Notice tone="info">{inviteMessage}</Notice> : null}
        <h2 className="text-2xl font-semibold tracking-tight text-stone-900">Configure sua empresa</h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-500">Sua conta está autenticada. Cadastre a primeira empresa e unidade para começar.</p>
        <Button variant="primary" size="lg" className="mt-6 w-full" onClick={onCreateCompany} icon={Plus}>Cadastrar minha empresa</Button>
        <Button className="mt-3 w-full" onClick={onDemo} icon={FlaskConical}>Abrir demonstração</Button>
        <Button className="mt-3 w-full" onClick={onSignOut}>Sair</Button>
      </AccessShell>
    )
  }
  const { notify } = useToast()
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false)
  const [resendBusy, setResendBusy] = useState(false)
  const [lastResendAt, setLastResendAt] = useState(0)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      if (mode === 'reset') {
        const result = await requestPasswordReset(email)
        if (result.error) throw result.error
        setMessage('Se o e-mail estiver cadastrado, você receberá as instruções para redefinir a senha.')
      } else {
        const result = mode === 'login' ? await signInWithPassword({ email, password }) : await signUpWithPassword({ email, password, name })
        if (result.error) throw result.error
        if (mode === 'signup' && !result.data.session) {
          setAwaitingConfirmation(true)
          setMessage('Cadastro realizado. Confirme seu endereço de e-mail para ativar o acesso. Depois, volte a esta tela para entrar.')
        }
      }

    } catch (error) {
      notify({ title: 'Não foi possível concluir', description: translateAuthError(error), tone: 'error' })
    } finally {
      setBusy(false)
    }

  }

  if (awaitingConfirmation) {
    const resend = async () => {
      if (Date.now() - lastResendAt < 30_000) {
        setMessage('Aguarde alguns segundos antes de solicitar outro e-mail.')
        return
      }
      setResendBusy(true)
      const result = await resendSignupEmail(email)
      setResendBusy(false)
      setLastResendAt(Date.now())
      if (result.error) notify({ title: 'Não foi possível reenviar', description: translateAuthError(result.error), tone: 'error' })
      else setMessage('Novo e-mail de confirmação enviado. Verifique também a pasta de spam.')
    }
    return (
      <AccessShell>
        <h2 className="text-2xl font-semibold tracking-tight text-stone-900">Confirme seu e-mail</h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-500">Enviamos um link de confirmação para <strong>{email}</strong>. O link pode expirar; nesse caso, solicite um novo.</p>
        {message ? <Notice title="Próximo passo" className="mt-5">{message}</Notice> : null}
        <Button variant="primary" size="lg" className="mt-5 w-full" onClick={resend} disabled={resendBusy}>{resendBusy ? 'Enviando…' : 'Reenviar e-mail de confirmação'}</Button>
        <Button className="mt-3 w-full" onClick={() => { setAwaitingConfirmation(false); setMode('login'); setMessage(null) }}>Voltar para entrar</Button>
      </AccessShell>
    )
  }

  return (
    <AccessShell>
      {inviteMessage ? <Notice tone="info">{inviteMessage}</Notice> : null}
      <h2 className="text-2xl font-semibold tracking-tight text-stone-900">{mode === 'login' ? 'Acessar sua conta' : mode === 'signup' ? 'Criar sua conta' : 'Recuperar senha'}</h2>
      <p className="mt-2 text-sm leading-relaxed text-stone-500">{mode === 'login' ? 'Entre com seu e-mail e senha para acessar as empresas autorizadas.' : mode === 'signup' ? 'Crie uma conta para cadastrar sua primeira empresa.' : 'Informe seu e-mail para receber um link de recuperação.'}</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {mode === 'signup' ? <Field label="Seu nome" htmlFor="auth-name" required><Input id="auth-name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required /></Field> : null}
        <Field label="E-mail" htmlFor="auth-email" required><Input id="auth-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></Field>
        {mode !== 'reset' ? <Field label="Senha" htmlFor="auth-password" required hint="Use pelo menos 6 caracteres."><Input id="auth-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={6} required /></Field> : null}
        {message ? <Notice title="Tudo certo" className="mt-2">{message}</Notice> : null}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar instruções'}</Button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm">
        {mode === 'login' ? <><button type="button" className="text-brand-700 hover:underline" onClick={() => setMode('reset')}>Esqueci minha senha</button><button type="button" className="text-brand-700 hover:underline" onClick={() => setMode('signup')}>Criar conta</button></> : <button type="button" className="text-brand-700 hover:underline" onClick={() => setMode('login')}>Voltar para entrar</button>}
      </div>
      {mode === 'login' ? <div className="mt-8 border-t border-stone-100 pt-6"><p className="text-sm font-medium text-stone-900">Quer conhecer antes?</p><p className="mt-1 text-[13px] leading-relaxed text-stone-500">Abra uma empresa fictícia sem misturar com seus dados reais.</p><Button className="mt-3" onClick={onDemo} icon={FlaskConical}>Abrir demonstração</Button></div> : null}
    </AccessShell>
  )
}

function translateAuthError(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  if (/invalid login credentials/i.test(message)) return 'E-mail ou senha inválidos.'
  if (/email not confirmed/i.test(message)) return 'Confirme seu e-mail antes de entrar. Se necessário, solicite um novo link.'
  if (/user already registered/i.test(message)) return 'Este e-mail já está cadastrado. Volte para entrar ou use a recuperação de senha.'
  if (/rate limit/i.test(message)) return 'Muitas tentativas em sequência. Aguarde um pouco e tente novamente.'
  return 'Verifique os dados e tente novamente.'
}
