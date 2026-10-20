import type { Order } from '@/types'
import { startOfDay } from '@/lib/date'

// Resumo simples do dia para a tela Início.

export interface DaySummary {
  revenue: number
  orderCount: number
  averageTicket: number
}

/** Pedidos de hoje, sem cancelados. Inclui pedidos em andamento. */
export function computeDaySummary(unitOrders: Order[], now: number): DaySummary {
  const today = startOfDay(now)
  const valid = unitOrders.filter((order) => order.createdAt >= today && order.createdAt <= now && order.status !== 'cancelado')
  const revenue = valid.reduce((sum, order) => sum + (order.paid ?? (order.payment ? order.total : 0)), 0)
  return { revenue, orderCount: valid.length, averageTicket: valid.length ? Math.round(revenue / valid.length) : 0 }
}

/** Pedidos em andamento, do mais antigo para o mais recente (ordem de atendimento). */
export function getActiveOrders(unitOrders: Order[]): Order[] {
  return unitOrders.filter((order) => order.status === 'novo' || order.status === 'preparando' || order.status === 'pronto').sort((a, b) => a.createdAt - b.createdAt)
}

export const WAITING_ALERT_MINUTES = 10
