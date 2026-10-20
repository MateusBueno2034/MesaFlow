import { useMemo } from 'react'
import { Bell, BellRing, Check, ChevronsUpDown, FlaskConical, LogOut, Menu, Settings, Store } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatLongDate, formatRelativeTime, initials } from '@/lib/format'
import { ROLE_LABELS } from '@/lib/labels'
import { useNow, usePersistentState } from '@/lib/hooks'
import { navigate } from '@/lib/router'
import { describeOrderTarget } from '@/services/orders'
import { STORAGE_KEYS } from '@/services/storage'
import { useWorkspace } from '@/services/store'
import { Badge } from '@/components/ui/Feedback'
import { Popover } from '@/components/ui/Overlay'
import { IconButton } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'

function UnitSwitcher() {
  const { unit, units, company, switchUnit } = useWorkspace()
  const { notify } = useToast()
  return (
    <Popover
      className="w-[min(20rem,calc(100vw-2rem))] p-1.5"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Unidade ativa: ${unit.name}. Trocar unidade`}
          className={cn('flex min-w-0 items-center gap-2.5 rounded-lg py-1.5 pl-1.5 pr-2 text-left transition-colors hover:bg-stone-100', open && 'bg-stone-100')}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-500">
            <Store size={16} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[11px] leading-4 text-stone-500">{company.name}</span>
            <span className="block truncate text-sm font-semibold leading-5 text-stone-900">{unit.name}</span>
          </span>
          <ChevronsUpDown size={15} className="shrink-0 text-stone-400" aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <div>
          <p className="px-2.5 pb-1.5 pt-1.5 text-[11px] font-medium uppercase tracking-wider text-stone-400">Unidade de operação</p>
          <ul role="listbox" aria-label="Unidades disponíveis">
            {units.map((item) => {
              const selected = item.id === unit.id
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      close()
                      if (selected) return
                      const result = switchUnit(item.id)
                      notify(result.ok ? { title: `Unidade alterada para ${item.name}`, description: 'Pedidos e indicadores agora são desta unidade.' } : { title: 'Não foi possível trocar de unidade', description: result.error, tone: 'error' })
                    }}
                    className={cn('flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-stone-100', selected && 'bg-stone-50')}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-stone-900">{item.name}</span>
                      {item.address ? <span className="block truncate text-xs text-stone-500">{item.address}</span> : null}
                    </span>
                    {selected ? <Check size={16} className="mt-0.5 text-brand-600" aria-hidden /> : null}
                  </button>
                </li>
              )
            })}
          </ul>
          {units.length === 1 ? <p className="mx-2.5 mb-1 mt-1.5 border-t border-stone-100 pt-2 text-xs text-stone-500">Para adicionar unidades, vá em Configurações.</p> : null}
        </div>
      )}
    </Popover>
  )
}

function NotificationsMenu() {
  const { data, unit } = useWorkspace()
  const now = useNow()
  const [seenMap, setSeenMap] = usePersistentState<Record<string, number>>(STORAGE_KEYS.notificationsSeen, {})
  const seenAt = seenMap[unit.id] ?? 0

  const notifications = useMemo(
    () =>
      data.orders
        .filter((order) => order.unitId === unit.id && (order.status === 'novo' || order.status === 'pronto'))
        .map((order) => ({ order, at: order.updatedAt }))
        .sort((a, b) => b.at - a.at)
        .slice(0, 8),
    [data.orders, unit.id],
  )
  const unread = notifications.filter((item) => item.at > seenAt).length

  return (
    <Popover
      align="end"
      className="w-[min(22rem,calc(100vw-1.5rem))] -mr-12 sm:mr-0"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={unread ? `Notificações: ${unread} não lidas` : 'Notificações'}
          className={cn('relative flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900', open && 'bg-stone-100 text-stone-900')}
        >
          <Bell size={18} aria-hidden />
          {unread ? <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white ring-2 ring-white tabular-nums">{unread}</span> : null}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-stone-900">Notificações</p>
              <p className="text-xs text-stone-500">Pedidos que precisam de atenção em {unit.name}</p>
            </div>
            <button
              type="button"
              disabled={unread === 0}
              onClick={() => setSeenMap({ ...seenMap, [unit.id]: Date.now() })}
              className="rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50 disabled:cursor-default disabled:text-stone-400 disabled:hover:bg-transparent"
            >
              Marcar como lidas
            </button>
          </div>
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-8 text-center">
              <BellRing size={20} className="text-stone-300" aria-hidden />
              <p className="mt-2 text-sm font-medium text-stone-700">Tudo em dia</p>
              <p className="text-xs text-stone-500">Nenhum pedido aguardando ação nesta unidade.</p>
            </div>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {notifications.map(({ order, at }) => (
                <li key={order.id}>
                  <button
                    type="button"
                    onClick={() => {
                      close()
                      navigate(`/pedidos?pedido=${order.id}`)
                    }}
                    className="flex w-full gap-3 px-4 py-2.5 text-left transition-colors hover:bg-stone-50"
                  >
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', at > seenAt ? (order.status === 'novo' ? 'bg-sky-500' : 'bg-brand-500') : 'bg-stone-200')} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-stone-900">
                        Pedido #{order.number} {order.status === 'novo' ? 'aguardando atendimento' : 'pronto para entrega'}
                      </span>
                      <span className="block truncate text-xs text-stone-500">{describeOrderTarget(order)} · {formatRelativeTime(at, now)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Popover>
  )
}

function ProfileMenu() {
  const { user, membership, isDemo, signOut } = useWorkspace()
  const { notify } = useToast()

  return (
    <Popover
      align="end"
      className="w-64"
      trigger={({ open, toggle }) => (
        <button type="button" onClick={toggle} aria-expanded={open} aria-label={`Perfil de ${user.name}`} className={cn('flex items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-stone-100 sm:pr-2.5', open && 'bg-stone-100')}>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800">{initials(user.name)}</span>
          <span className="hidden text-left sm:block">
            <span className="block text-[13px] font-medium leading-4 text-stone-900">{user.name}</span>
            <span className="block text-[11px] leading-4 text-stone-500">{ROLE_LABELS[membership.role]}</span>
          </span>
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="border-b border-stone-100 px-4 py-3">
            <p className="text-sm font-semibold text-stone-900">{user.name}</p>
            <p className="text-xs text-stone-500">{membership.title || ROLE_LABELS[membership.role]}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="brand">{ROLE_LABELS[membership.role]}</Badge>
              {isDemo ? <Badge tone="warning">Demonstração</Badge> : null}
            </div>
          </div>
          <div className="p-1.5">
            <button
              type="button"
              onClick={() => {
                close()
                navigate('/configuracoes')
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-stone-700 hover:bg-stone-100"
            >
              <Settings size={16} className="text-stone-400" aria-hidden />
              Configurações
            </button>
            <button
              type="button"
              onClick={() => {
                close()
                signOut()
                notify({ title: isDemo ? 'Você saiu da demonstração' : 'Você saiu', tone: 'info' })
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-stone-700 hover:bg-stone-100"
            >
              <LogOut size={16} className="text-stone-400" aria-hidden />
              {isDemo ? 'Sair da demonstração' : 'Sair'}
            </button>
          </div>
        </div>
      )}
    </Popover>
  )
}

function DemoBadge() {
  const { isDemo } = useWorkspace()
  if (!isDemo) return null
  return (
    <span className="ml-1 hidden items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200 sm:inline-flex">
      <FlaskConical size={13} aria-hidden />
      Demonstração
    </span>
  )
}

export function Header({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const now = useNow(60_000)
  return (
    <header className="sticky top-0 z-20 h-16 border-b border-stone-200 bg-white/90 backdrop-blur-md">
      <div className="flex h-full items-center gap-1.5 px-3 sm:px-6 lg:px-8">
        <IconButton icon={Menu} label="Abrir menu" onClick={onOpenMobileMenu} className="md:hidden" />
        <UnitSwitcher />
        <DemoBadge />
        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <span className="mr-3 hidden text-[13px] text-stone-500 xl:inline">{formatLongDate(now)}</span>
          <NotificationsMenu />
          <span className="mx-1 hidden h-6 w-px bg-stone-200 sm:block" aria-hidden />
          <ProfileMenu />
        </div>
      </div>
    </header>
  )
}
