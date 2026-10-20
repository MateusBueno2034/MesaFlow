import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { cn } from '@/lib/cn'

type ToastTone = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  title: string
  description?: string
  tone: ToastTone
}

interface ToastContextValue {
  notify: (toast: Omit<ToastItem, 'id' | 'tone'> & { tone?: ToastTone }) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info }
const ICON_COLORS = { success: 'text-brand-600', error: 'text-rose-600', info: 'text-sky-600' }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const counter = useRef(0)

  const dismiss = useCallback((id: number) => setToasts((items) => items.filter((item) => item.id !== id)), [])

  const notify = useCallback<ToastContextValue['notify']>((toast) => {
    counter.current += 1
    const id = counter.current
    setToasts((items) => [...items.slice(-2), { id, tone: toast.tone ?? 'success', title: toast.title, description: toast.description }])
    window.setTimeout(() => dismiss(id), 4000)
  }, [dismiss])

  const value = useMemo(() => ({ notify }), [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5 sm:items-end">
        {toasts.map((toast) => {
          const Icon = ICONS[toast.tone]
          return (
            <div key={toast.id} role={toast.tone === 'error' ? 'alert' : 'status'} className="pointer-events-auto flex w-full max-w-sm animate-rise-in items-start gap-2.5 rounded-xl border border-stone-200 bg-white px-3.5 py-3 shadow-overlay">
              <Icon size={18} className={cn('mt-px shrink-0', ICON_COLORS[toast.tone])} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-stone-900">{toast.title}</p>
                {toast.description ? <p className="mt-0.5 text-[13px] text-stone-500">{toast.description}</p> : null}
              </div>
              <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dispensar aviso" className="-mr-1 flex h-6 w-6 items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-stone-700">
                <X size={14} aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast deve ser usado dentro de ToastProvider.')
  return context
}
