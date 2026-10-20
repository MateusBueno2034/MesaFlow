import { cn } from '@/lib/cn'

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm shadow-brand-900/20', className)} aria-hidden>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 16.5V9.75a3.25 3.25 0 0 1 6.5 0v6.75" />
        <path d="M11.5 12a3.25 3.25 0 0 1 6.5 0v4.5" />
        <path d="M3.5 20h17" opacity="0.55" />
      </svg>
    </span>
  )
}

export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className={cn('text-[17px] font-semibold tracking-tight', inverted ? 'text-white' : 'text-stone-900')}>MesaFlow</span>
    </span>
  )
}
