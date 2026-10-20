import { BR_TIME_ZONE, DAY, HOUR, MINUTE, startOfDay } from './date'

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const compactCurrencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const numberFormatter = new Intl.NumberFormat('pt-BR')
const percentFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
  signDisplay: 'exceptZero',
})
const shareFormatter = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })
const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: BR_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
})
const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: BR_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
const shortDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: BR_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
})
const weekdayFormatter = new Intl.DateTimeFormat('pt-BR', { timeZone: BR_TIME_ZONE, weekday: 'short' })
const longDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: BR_TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

export function formatCurrency(cents: number): string {
  return currencyFormatter.format(cents / 100)
}

export function formatCompactCurrency(cents: number): string {
  return compactCurrencyFormatter.format(cents / 100)
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

export function formatPercentChange(ratio: number): string {
  return percentFormatter.format(ratio)
}

export function formatShare(ratio: number): string {
  return shareFormatter.format(ratio)
}

export function formatTime(ms: number): string {
  return timeFormatter.format(ms)
}

export function formatDate(ms: number): string {
  return dateFormatter.format(ms)
}

export function formatShortDate(ms: number): string {
  return shortDateFormatter.format(ms)
}

export function formatWeekday(ms: number): string {
  return weekdayFormatter.format(ms).replace('.', '')
}

export function formatLongDate(ms: number): string {
  const text = longDateFormatter.format(ms)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function formatDateTime(ms: number): string {
  return `${formatDate(ms)} às ${formatTime(ms)}`
}

/** Texto relativo curto: "agora", "há 5 min", "ontem às 14:20"… */
export function formatRelativeTime(ms: number, now: number): string {
  const diff = now - ms
  const today = startOfDay(now)
  if (diff < 0) return ms < today + DAY ? `hoje às ${formatTime(ms)}` : formatDateTime(ms)
  if (diff < MINUTE) return 'agora'
  if (diff < HOUR) return `há ${Math.floor(diff / MINUTE)} min`
  if (ms >= today && diff < 6 * HOUR) return `há ${Math.floor(diff / HOUR)} h`
  if (ms >= today) return `hoje às ${formatTime(ms)}`
  if (ms >= today - DAY) return `ontem às ${formatTime(ms)}`
  return `${formatShortDate(ms)} às ${formatTime(ms)}`
}

/** Duração entre dois instantes: "8 min", "1 h 05 min". */
export function formatDuration(from: number, to: number): string {
  const minutes = Math.max(0, Math.floor((to - from) / MINUTE))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')} min`
}

/**
 * Converte o texto digitado em um campo de preço ("12,50", "R$ 1.299,90", "12.5") para centavos.
 * Retorna null quando o valor não é um número válido.
 */
export function parseCurrencyInput(value: string): number | null {
  let normalized = value.trim().replace(/^R\$/i, '').replace(/\s/g, '')
  if (normalized === '') return null
  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.')
  } else if (!/^\d+\.\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '')
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  return Math.round(Number.parseFloat(normalized) * 100)
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase()
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`
}
