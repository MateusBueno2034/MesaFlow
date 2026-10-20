import { useEffect, useState, type ComponentType } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { navigate, useRoute } from '@/lib/router'
import { AppStoreProvider, useAppStore } from '@/services/store'
import { AppShell } from '@/components/layout/AppShell'
import { LogoMark } from '@/components/layout/Logo'
import { NAV_ITEMS } from '@/components/layout/navigation'
import { Button } from '@/components/ui/Button'
import { ErrorState, Spinner } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Overlay'
import { ToastProvider } from '@/components/ui/Toast'
import { AccessPage } from '@/pages/AccessPage'
import { OnboardingPage } from '@/pages/OnboardingPage'
import { HomePage } from '@/pages/HomePage'
import { OrdersPage } from '@/pages/orders/OrdersPage'
import { TabsPage } from '@/pages/TabsPage'
import { ProductsPage } from '@/pages/products/ProductsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { CashPage } from '@/pages/CashPage'
import { InventoryPage } from '@/pages/InventoryPage'
import { acceptRemoteMemberInvitation } from '@/services/remoteWorkspace'

const PAGES: Record<string, ComponentType> = {
  '/inicio': HomePage,
  '/pedidos': OrdersPage,
  '/comandas': TabsPage,
  '/produtos': ProductsPage,
  '/configuracoes': SettingsPage,
  '/caixa': CashPage,
  '/estoque': InventoryPage,
}

const PAGE_TITLES: Record<string, string> = Object.fromEntries(NAV_ITEMS.map((item) => [item.path, item.label]))

function BootScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <LogoMark className="h-10 w-10" />
      <Spinner label="Carregando MesaFlow" />
    </div>
  )
}

function AuthenticatedApp() {
  const route = useRoute()
  const Page = PAGES[route.path] ?? null

  // Rotas desconhecidas (inclusive o antigo #/dashboard) voltam para o Início.
  useEffect(() => {
    if (!Page) navigate('/inicio', { replace: true })
  }, [Page])

  useEffect(() => {
    document.title = `${PAGE_TITLES[route.path] ?? 'Início'} · MesaFlow`
  }, [route.path])

  return <AppShell currentPath={route.path}>{Page ? <Page /> : null}</AppShell>
}

function RecoveryScreen() {
  const { errorMessage, errorKind, downloadStoredWorkspace, recoverWorkspace, retryLoad, signOut } = useAppStore()
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-stone-200 bg-white shadow-panel">
        <ErrorState
          title={errorKind === 'remote' ? 'Não foi possível conectar à sua empresa' : 'Não foi possível abrir os dados locais'}
          description={errorKind === 'remote'
            ? `${errorMessage ?? 'Não conseguimos carregar os dados da sua empresa neste momento.'} Tente novamente ou volte ao acesso.`
            : `${errorMessage ?? 'O arquivo local não pôde ser lido.'} Seus dados locais não foram alterados automaticamente.`}
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button icon={RotateCcw} onClick={retryLoad}>Tentar novamente</Button>
              {errorKind === 'remote' ? <Button onClick={signOut}>Voltar ao login</Button> : null}
              {errorKind === 'local-data' ? <Button icon={Download} onClick={downloadStoredWorkspace}>Baixar cópia</Button> : null}
              {errorKind === 'local-data' ? <Button variant="danger-ghost" icon={RotateCcw} onClick={() => setConfirm(true)}>Começar do zero</Button> : null}
            </div>
          }
        />
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Começar do zero?"
        description="O conteúdo atual será guardado em uma cópia de segurança neste navegador e o sistema abrirá sem dados. A demonstração não é afetada."
        confirmLabel="Guardar cópia e começar do zero"
        onConfirm={() => {
          setConfirm(false)
          recoverWorkspace()
        }}
      />
    </div>
  )
}

function Root() {
  const { status, session, authenticated, active, signOut, retryLoad } = useAppStore()
  const [view, setView] = useState<'access' | 'onboarding'>('access')
  const [inviteMessage, setInviteMessage] = useState<string | null>(null)

  useEffect(() => {
    if (status === 'ready' && !session) document.title = 'Acessar · MesaFlow'
  }, [status, session])

  // Sessão que não corresponde mais a um vínculo válido é encerrada.
  useEffect(() => {
    if (status === 'ready' && session && !active) signOut()
  }, [status, session, active, signOut])

  useEffect(() => {
    if (!session && !authenticated) setView('access')
  }, [session, authenticated])

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('invite')
    if (!authenticated || !token) return
    let cancelled = false
    acceptRemoteMemberInvitation(token)
      .then(() => {
        if (cancelled) return
        window.history.replaceState({}, '', window.location.pathname)
        setInviteMessage('Convite aceito. Carregando a empresa da equipe.')
        retryLoad()
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setInviteMessage(
            error instanceof Error
              ? error.message
              : 'Não foi possível aceitar este convite.',
          )
      })
    return () => {
      cancelled = true
    }
  }, [authenticated, retryLoad])

  if (status === 'loading') return <BootScreen />
  if (status === 'error') return <RecoveryScreen />
  if (!session || !active) {
    return view === 'onboarding' ? <OnboardingPage onCancel={() => setView('access')} /> : <AccessPage authenticated={authenticated} inviteMessage={inviteMessage} onCreateCompany={() => setView('onboarding')} />
  }
  return <AuthenticatedApp />
}

export default function App() {
  return (
    <ToastProvider>
      <AppStoreProvider>
        <Root />
      </AppStoreProvider>
    </ToastProvider>
  )
}
