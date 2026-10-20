/**
 * Utilitários de data fixados no fuso de São Paulo (UTC-3, sem horário de verão desde 2019).
 * "Hoje", horas e dias são sempre calculados neste fuso, independentemente do fuso do navegador.
 */
export const BR_TIME_ZONE = 'America/Sao_Paulo'
export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
const SP_OFFSET = -3 * HOUR

export function startOfDay(ms: number): number {
  return Math.floor((ms + SP_OFFSET) / DAY) * DAY - SP_OFFSET
}

export function dayKey(ms: number): string {
  return new Date(ms + SP_OFFSET).toISOString().slice(0, 10)
}

export function daysBetweenKeys(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY)
}

export function hourOf(ms: number): number {
  return new Date(ms + SP_OFFSET).getUTCHours()
}

export function fractionalHourOf(ms: number): number {
  const date = new Date(ms + SP_OFFSET)
  return date.getUTCHours() + date.getUTCMinutes() / 60
}

/** 0 = domingo … 6 = sábado. */
export function weekdayOf(ms: number): number {
  return new Date(ms + SP_OFFSET).getUTCDay()
}
