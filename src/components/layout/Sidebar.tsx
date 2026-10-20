import { useMemo } from 'react'
import { FlaskConical, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useWorkspace } from '@/services/store'
import { NAV_ITEMS } from './navigation'
import { Logo, LogoMark } from './Logo'

/**
 * rail: apenas ícones · expanded: ícones e rótulos · responsive: ícones no tablet, rótulos no desktop.
 */
type SidebarMode = 'rail' | 'expanded' | 'responsive'

function labelClass(mode: SidebarMode): string {
  return mode === 'rail' ? 'hidden' : mode === 'responsive' ? 'hidden lg:inline' : ''
}

function blockLabelClass(mode: SidebarMode): string {
  return mode === 'rail' ? 'hidden' : mode === 'responsive' ? 'hidden lg:block' : 'block'
}

function railOnlyClass(mode: SidebarMode): string {
  return mode === 'rail' ? '' : mode === 'responsive' ? 'lg:hidden' : 'hidden'
}

function SidebarContent({ mode, currentPath, onNavigate }: { mode: SidebarMode; currentPath: string; onNavigate?: () => void }) {
  const { data, unit, company, isDemo } = useWorkspace()
  const waitingCount = useMemo(() => data.orders.filter((order) => order.unitId === unit.id && order.status === 'novo').length, [data.orders, unit.id])
  const label = labelClass(mode)
  const railOnly = railOnlyClass(mode)

  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 shrink-0 items-center border-b border-stone-100', mode === 'expanded' ? 'px-5' : mode === 'rail' ? 'justify-center' : 'justify-center lg:justify-start lg:px-5')}>
        <span className={label}>
          <Logo />
        </span>
        <span className={railOnly}>
          <LogoMark />
        </span>
      </div>

      <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-4">
        <p className={cn('mb-1.5 truncate px-2.5 text-[11px] font-medium uppercase tracking-wider text-stone-400', blockLabelClass(mode))}>{company.name}</p>
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = currentPath === item.path
            const Icon = item.icon
            const badge = item.path === '/pedidos' && waitingCount > 0 ? waitingCount : null
            return (
              <li key={item.path}>
                <a
                  href={`#${item.path}`}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  title={mode !== 'expanded' ? item.label : undefined}
                  className={cn(
                    'group relative flex h-10 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                    mode === 'rail' && 'justify-center',
                    mode === 'responsive' && 'justify-center lg:justify-start',
                    active ? 'bg-brand-50 font-medium text-brand-800' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900',
                  )}
                >
                  <span className="relative">
                    <Icon size={18} className={active ? 'text-brand-600' : 'text-stone-400 group-hover:text-stone-600'} aria-hidden />
                    {badge ? <span className={cn('absolute -right-1 -top-1 h-2 w-2 rounded-full bg-sky-500 ring-2 ring-white', railOnly)} aria-hidden /> : null}
                  </span>
                  <span className={cn('flex-1', label)}>{item.label}</span>
                  {badge ? (
                    <span className={cn('rounded-full bg-sky-100 px-1.5 text-[11px] font-semibold leading-5 text-sky-800 tabular-nums', label)} aria-label={`${badge} pedidos novos`}>
                      {badge}
                    </span>
                  ) : null}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>

      {isDemo ? (
        <div className={cn('mx-3 mb-3 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3 py-2.5', blockLabelClass(mode))}>
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-900">
            <FlaskConical size={13} className="text-amber-600" aria-hidden />
            Modo demonstração
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-amber-800">Dados fictícios, separados da sua empresa.</p>
        </div>
      ) : null}
    </div>
  )
}

interface SidebarProps {
  collapsed: boolean
  onToggleCollapsed: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
  currentPath: string
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile, currentPath }: SidebarProps) {
  return (
    <>
      <aside className={cn('fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-stone-200 bg-white transition-[width] duration-200 ease-out md:flex', collapsed ? 'w-[72px]' : 'w-[72px] lg:w-60')}>
        <SidebarContent mode={collapsed ? 'rail' : 'responsive'} currentPath={currentPath} />
        <div className="hidden border-t border-stone-100 p-3 lg:block">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className={cn('flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-sm text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900', collapsed && 'justify-center')}
          >
            {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
            {collapsed ? null : <span>Recolher menu</span>}
          </button>
        </div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 animate-fade-in bg-stone-950/30" onClick={onCloseMobile} aria-hidden />
          <aside role="dialog" aria-modal="true" aria-label="Menu de navegação" className="relative flex h-full w-72 max-w-[85vw] animate-slide-in-left flex-col bg-white shadow-overlay">
            <button type="button" onClick={onCloseMobile} aria-label="Fechar menu" className="absolute right-3 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700">
              <X size={18} aria-hidden />
            </button>
            <SidebarContent mode="expanded" currentPath={currentPath} onNavigate={onCloseMobile} />
          </aside>
        </div>
      ) : null}
    </>
  )
}
