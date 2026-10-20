import type { ReactNode } from 'react'
import { CircleAlert, Info, LoaderCircle, ShoppingBag, Store, TriangleAlert, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import type { OrderChannel, OrderStatus } from '@/types'
import { cn } from '@/lib/cn'
import { CHANNEL_LABELS, STATUS_LABELS } from '@/lib/labels'

export type Tone = 'neutral' | 'brand' | 'info' | 'warning' | 'danger'

const BADGE_TONES: Record<Tone, string> = {
  neutral: 'bg-stone-100 text-stone-700 ring-stone-200/80',
  brand: 'bg-brand-50 text-brand-800 ring-brand-200/80',
  info: 'bg-sky-50 text-sky-800 ring-sky-200/80',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200/80',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200/80',
}

const DOT_TONES: Record<Tone, string> = {
  neutral: 'bg-stone-400',
  brand: 'bg-brand-500',
  info: 'bg-sky-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
}

interface BadgeProps {
  tone?: Tone
  dot?: boolean
  pulse?: boolean
  className?: string
  children: ReactNode
}

export function Badge({ tone = 'neutral', dot, pulse, className, children }: BadgeProps) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset', BADGE_TONES[tone], className)}>
      {dot ? (
        <span className="relative flex h-1.5 w-1.5">
          {pulse ? <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', DOT_TONES[tone])} /> : null}
          <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', DOT_TONES[tone])} />
        </span>
      ) : null}
      {children}
    </span>
  )
}

export const STATUS_TONES: Record<OrderStatus, Tone> = {
  novo: 'info',
  preparando: 'warning',
  pronto: 'brand',
  entregue: 'neutral',
  cancelado: 'danger',
}

export function StatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <Badge tone={STATUS_TONES[status]} dot pulse={status === 'novo'} className={className}>
      {STATUS_LABELS[status]}
    </Badge>
  )
}

export const CHANNEL_ICONS: Record<OrderChannel, LucideIcon> = {
  balcao: Store,
  retirada: ShoppingBag,
  mesa: UtensilsCrossed,
}

export function ChannelLabel({ channel, tableNumber, className }: { channel: OrderChannel; tableNumber?: number | null; className?: string }) {
  const Icon = CHANNEL_ICONS[channel]
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] text-stone-600', className)}>
      <Icon size={14} className="text-stone-400" aria-hidden />
      {channel === 'mesa' && tableNumber ? `Mesa ${String(tableNumber).padStart(2, '0')}` : CHANNEL_LABELS[channel]}
    </span>
  )
}

export function Spinner({ className, label = 'Carregando' }: { className?: string; label?: string }) {
  return <LoaderCircle className={cn('animate-spin text-stone-400', className)} size={20} role="status" aria-label={label} />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-stone-200/70', className)} aria-hidden />
}

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
  compact?: boolean
}

export function EmptyState({ icon: Icon, title, description, action, className, compact }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-8' : 'px-6 py-14', className)}>
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-400">
        <Icon size={20} aria-hidden />
      </div>
      <p className="text-sm font-semibold text-stone-800">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-stone-500">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function ErrorState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
        <CircleAlert size={20} aria-hidden />
      </div>
      <p className="text-sm font-semibold text-stone-900">{title}</p>
      <p className="mt-1 max-w-md text-[13px] leading-relaxed text-stone-500">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

interface NoticeProps {
  tone?: 'info' | 'warning'
  title?: string
  children: ReactNode
  className?: string
}

export function Notice({ tone = 'info', title, children, className }: NoticeProps) {
  const Icon = tone === 'warning' ? TriangleAlert : Info
  return (
    <div className={cn('flex gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed', tone === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-stone-200 bg-stone-50 text-stone-600', className)}>
      <Icon size={16} className={cn('mt-0.5 shrink-0', tone === 'warning' ? 'text-amber-600' : 'text-stone-400')} aria-hidden />
      <div>
        {title ? <p className="font-medium text-stone-900">{title}</p> : null}
        {children}
      </div>
    </div>
  )
}
