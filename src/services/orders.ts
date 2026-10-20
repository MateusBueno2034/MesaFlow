import type { Order, OrderChannel, OrderStatus, PaymentMethod, Product } from '@/types'
import { DAY, startOfDay } from '@/lib/date'
import { createId } from '@/lib/id'
import { CHANNEL_LABELS } from '@/lib/labels'

export const STATUS_FLOW: OrderStatus[] = ['novo', 'preparando', 'pronto', 'entregue']
export const ACTIVE_STATUSES: OrderStatus[] = ['novo', 'preparando', 'pronto']

/** Nome da ação que leva o pedido à próxima etapa. */
export const NEXT_ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  novo: 'Começar preparo',
  preparando: 'Marcar como pronto',
  pronto: 'Concluir pedido',
}

export function getNextStatus(status: OrderStatus): OrderStatus | null {
  const index = STATUS_FLOW.indexOf(status)
  return index >= 0 && index < STATUS_FLOW.length - 1 ? STATUS_FLOW[index + 1] : null
}

export function isActiveStatus(status: OrderStatus): boolean {
  return ACTIVE_STATUSES.includes(status)
}

export function isValidTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (to === 'cancelado') return isActiveStatus(from)
  return getNextStatus(from) === to
}

export class OrderTransitionError extends Error {}

/** Aplica uma mudança de status, registrando o evento no histórico do pedido. */
export function transitionOrder(order: Order, status: OrderStatus, actor: string, at: number): Order {
  if (!isValidTransition(order.status, status)) throw new OrderTransitionError('Esta alteração não é permitida para o pedido.')
  return { ...order, status, updatedAt: at, history: [...order.history, { status, at, actor }] }
}

export function formatTable(tableNumber: number): string {
  return `Mesa ${String(tableNumber).padStart(2, '0')}`
}

/** Identificação do pedido: mesa, nome do cliente ou modalidade. */
export function describeOrderTarget(order: Order): string {
  if (order.channel === 'mesa' && order.tableNumber !== null) {
    return order.customerName ? `${formatTable(order.tableNumber)} · ${order.customerName}` : formatTable(order.tableNumber)
  }
  return order.customerName ?? CHANNEL_LABELS[order.channel]
}

export function summarizeItems(order: Order): string {
  return order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')
}

// ---------------------------------------------------------------------------
// Filtros da lista de pedidos
// ---------------------------------------------------------------------------

export type OrderView = 'andamento' | 'concluidos' | 'cancelados' | 'todos'
export type OrderPeriod = 'hoje' | '7d' | 'todos'

export const ORDER_VIEWS: { value: OrderView; label: string }[] = [
  { value: 'andamento', label: 'Em andamento' },
  { value: 'concluidos', label: 'Concluídos' },
  { value: 'cancelados', label: 'Cancelados' },
  { value: 'todos', label: 'Todos' },
]

export const ORDER_PERIOD_OPTIONS: { value: OrderPeriod; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7d', label: 'Últimos 7 dias' },
  { value: 'todos', label: 'Todo o período' },
]

export interface OrderFilters {
  search: string
  view: OrderView
  period: OrderPeriod
}

function matchesView(order: Order, view: OrderView): boolean {
  switch (view) {
    case 'andamento':
      return isActiveStatus(order.status)
    case 'concluidos':
      return order.status === 'entregue'
    case 'cancelados':
      return order.status === 'cancelado'
    case 'todos':
      return true
  }
}

function matchesPeriod(order: Order, period: OrderPeriod, now: number): boolean {
  const today = startOfDay(now)
  if (period === 'hoje') return order.createdAt >= today
  if (period === '7d') return order.createdAt >= today - 6 * DAY
  return true
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function matchesSearch(order: Order, search: string): boolean {
  const query = normalize(search.trim()).replace(/^#/, '')
  if (!query) return true
  if (String(order.number).includes(query)) return true
  if (order.customerName && normalize(order.customerName).includes(query)) return true
  if (order.tableNumber !== null && `mesa ${order.tableNumber}`.includes(query)) return true
  return false
}

/**
 * Pedidos em andamento aparecem sempre, independentemente do período, para que nada
 * fique esquecido. Os demais respeitam o período escolhido.
 */
export function filterOrders(orders: Order[], filters: OrderFilters, now: number, view: OrderView = filters.view): Order[] {
  return orders.filter(
    (order) =>
      matchesView(order, view) &&
      (view === 'andamento' || matchesPeriod(order, filters.period, now)) &&
      matchesSearch(order, filters.search),
  )
}

export function countByView(orders: Order[], filters: OrderFilters, now: number): Record<OrderView, number> {
  return {
    andamento: filterOrders(orders, filters, now, 'andamento').length,
    concluidos: filterOrders(orders, filters, now, 'concluidos').length,
    cancelados: filterOrders(orders, filters, now, 'cancelados').length,
    todos: filterOrders(orders, filters, now, 'todos').length,
  }
}

// ---------------------------------------------------------------------------
// Novo pedido
// ---------------------------------------------------------------------------

export interface NewOrderValues {
  channel: OrderChannel
  tableNumber: string
  customerName: string
  payment: PaymentMethod | ''
  serviceFee: boolean
  quantities: Record<string, number>
}

export const EMPTY_NEW_ORDER: NewOrderValues = { channel: 'balcao', tableNumber: '', customerName: '', payment: '', serviceFee: true, quantities: {} }

export type NewOrderErrors = Partial<Record<'items' | 'tableNumber' | 'customerName', string>>

export interface NewOrderInput {
  channel: OrderChannel
  tableNumber: number | null
  customerName: string | null
  payment: PaymentMethod | null
  serviceFee: boolean
  items: { productId: string; quantity: number }[]
}

export const SERVICE_FEE_RATE = 0.1

export function validateNewOrder(values: NewOrderValues): { errors: NewOrderErrors; input: NewOrderInput | null } {
  const errors: NewOrderErrors = {}
  const items = Object.entries(values.quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([productId, quantity]) => ({ productId, quantity }))
  if (items.length === 0) errors.items = 'Adicione pelo menos um produto.'

  let tableNumber: number | null = null
  if (values.channel === 'mesa') {
    const parsed = Number(values.tableNumber)
    if (!values.tableNumber.trim()) errors.tableNumber = 'Informe o número da mesa.'
    else if (!Number.isInteger(parsed) || parsed < 1 || parsed > 999) errors.tableNumber = 'Use um número entre 1 e 999.'
    else tableNumber = parsed
  }
  const customerName = values.customerName.trim().replace(/\s+/g, ' ')
  if (customerName.length > 60) errors.customerName = 'Use no máximo 60 caracteres.'

  if (Object.keys(errors).length > 0) return { errors, input: null }
  return {
    errors,
    input: {
      channel: values.channel,
      tableNumber,
      customerName: customerName || null,
      payment: values.payment || null,
      serviceFee: values.channel === 'mesa' && values.serviceFee,
      items,
    },
  }
}

export function calculateTotals(items: { unitPrice: number; quantity: number }[], serviceFee: boolean): { subtotal: number; serviceFee: number; total: number } {
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const fee = serviceFee ? Math.round(subtotal * SERVICE_FEE_RATE) : 0
  return { subtotal, serviceFee: fee, total: subtotal + fee }
}

export class NewOrderError extends Error {}

/** Monta o pedido com número sequencial por unidade. */
export function buildNewOrder(input: NewOrderInput, products: Product[], unitId: string, unitOrders: Order[], actor: string, now: number): Order {
  const items = input.items.map(({ productId, quantity }) => {
    const product = products.find((item) => item.id === productId)
    if (!product || !product.active) throw new NewOrderError('Um dos produtos escolhidos não está mais disponível.')
    return { productId, name: product.name, unitPrice: product.price, quantity }
  })
  const number = unitOrders.reduce((max, order) => Math.max(max, order.number), 0) + 1
  return {
    id: createId('ord'),
    unitId,
    number,
    channel: input.channel,
    tableNumber: input.tableNumber,
    customerName: input.customerName,
    items,
    ...calculateTotals(items, input.serviceFee),
    payment: input.payment,
    status: 'novo',
    createdAt: now,
    updatedAt: now,
    history: [{ status: 'novo', at: now, actor }],
  }
}
