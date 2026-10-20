import { useEffect, useState, type ReactNode } from 'react'
import { FlaskConical, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/cn'
import { usePersistentState } from '@/lib/hooks'
import { STORAGE_KEYS } from '@/services/storage'
import { useWorkspace } from '@/services/store'
import { Header } from './Header'
import { Sidebar } from './Sidebar'

export function AppShell({ currentPath, children }: { currentPath: string; children: ReactNode }) {
  const { storageAvailable, isDemo, signOut } = useWorkspace()
  const [collapsed, setCollapsed] = usePersistentState<boolean>(STORAGE_KEYS.sidebarCollapsed, false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0 })
  }, [currentPath])

  return (
    <div className="min-h-dvh">
      <Sidebar collapsed={collapsed} onToggleCollapsed={() => setCollapsed(!collapsed)} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} currentPath={currentPath} />
      <div className={cn('flex min-h-dvh flex-col transition-[padding] duration-200 ease-out md:pl-[72px]', !collapsed && 'lg:pl-60')}>
        <Header onOpenMobileMenu={() => setMobileOpen(true)} />
        {isDemo ? (
          <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[13px] text-amber-900 sm:px-6 lg:px-8">
            <span className="flex items-center gap-2">
              <FlaskConical size={15} className="shrink-0 text-amber-600" aria-hidden />
              <span><strong className="font-semibold">Modo demonstração.</strong> Empresa e pedidos fictícios, guardados separadamente dos dados da sua empresa.</span>
            </span>
            <button type="button" onClick={signOut} className="font-medium underline underline-offset-2 hover:text-amber-950">Sair da demonstração</button>
          </div>
        ) : null}
        {!storageAvailable ? (
          <div role="status" className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[13px] text-amber-900 sm:px-6 lg:px-8">
            <TriangleAlert size={15} className="shrink-0 text-amber-600" aria-hidden />
            O armazenamento local está indisponível neste navegador. As alterações funcionam, mas serão perdidas ao recarregar a página.
          </div>
        ) : null}
        <main id="conteudo" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  )
}
