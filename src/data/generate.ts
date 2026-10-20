import type { AppData, Order, OrderChannel, OrderEvent, OrderItem, PaymentMethod, Product, Unit } from '@/types'
import { DAY, HOUR, MINUTE, dayKey, fractionalHourOf, hourOf, startOfDay, weekdayOf } from '@/lib/date'
import { createRng, pick, randInt, weightedPick, type Rng } from '@/lib/random'
import {
  CUSTOMER_NAMES,
  DEMO_CATEGORIES,
  DEMO_COMPANY,
  DEMO_MEMBERSHIPS,
  DEMO_UNITS,
  DEMO_USERS,
  DEMO_USER_ID,
  PRODUCT_SEEDS,
  UNIT_PROFILES,
  type ProductSeed,
  type UnitProfile,
} from './seed'

// SOMENTE PARA O MODO DEMONSTRAÇÃO. Gera o histórico fictício (30 dias) de forma determinística: mesma semente,
// mesmos pedidos. O resultado é salvo no armazenamento local e reutilizado depois.

const HISTORY_DAYS = 30
const CHANNELS: OrderChannel[] = ['balcao', 'retirada', 'mesa']
const PAYMENTS: PaymentMethod[] = ['pix', 'credito', 'debito', 'dinheiro']
const PAYMENT_WEIGHTS: Record<PaymentMethod, number> = { pix: 40, credito: 30, debito: 20, dinheiro: 10 }

/** Multiplicador de demanda por categoria: [manhã, almoço, tarde, noite]. */
const CATEGORY_DAYPART: Record<string, [number, number, number, number]> = {
  'cat-cafes': [3, 0.8, 2.2, 0.4],
  'cat-padaria': [3, 0.5, 2, 0.3],
  'cat-lanches': [0.8, 1, 1, 2],
  'cat-pratos': [0.05, 3, 0.4, 2.2],
  'cat-saladas': [0.2, 1.5, 0.6, 0.8],
  'cat-sobremesas': [0.3, 1.2, 1.6, 1.3],
  'cat-bebidas': [1, 1.5, 1.2, 1.6],
}

const WEEKDAY_MULTIPLIER = [1.2, 0.85, 0.9, 1, 1, 1.15, 1.3]

function daypart(hour: number): 0 | 1 | 2 | 3 {
  if (hour < 11) return 0
  if (hour < 15) return 1
  if (hour < 18) return 2
  return 3
}

function productWeight(seed: ProductSeed, hour: number, weekday: number): number {
  if (seed.weekdays && !seed.weekdays.includes(weekday)) return 0
  if (seed.fromHour !== undefined && hour < seed.fromHour) return 0
  const base = seed.popularity * CATEGORY_DAYPART[seed.categoryId][daypart(hour)]
  return seed.active === false ? base * 0.12 : base
}

function gaussian(x: number, mean: number, deviation: number): number {
  return Math.exp(-((x - mean) ** 2) / (2 * deviation ** 2))
}

/** Curva de movimento ao longo do dia: café da manhã, almoço, lanche da tarde e jantar. */
function demand(hour: number): number {
  return 0.25 + 0.6 * gaussian(hour, 8.5, 0.9) + 1.6 * gaussian(hour, 12.75, 1.1) + 0.4 * gaussian(hour, 16.5, 1) + 1.1 * gaussian(hour, 20, 1.4)
}

const MAX_DEMAND = Math.max(...Array.from({ length: 241 }, (_, index) => demand(index / 10)))

function sampleTime(rng: Rng, start: number, end: number): number {
  for (let attempt = 0; attempt < 80; attempt++) {
    const candidate = start + rng() * (end - start)
    if (rng() * MAX_DEMAND < demand(fractionalHourOf(candidate))) return Math.round(candidate)
  }
  return Math.round(start + rng() * (end - start))
}

function parseClock(value: string): number {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * HOUR + minutes * MINUTE
}

type DraftOrder = Omit<Order, 'id' | 'number'>

function buildOrder(rng: Rng, unit: Unit, profile: UnitProfile, createdAt: number, now: number): DraftOrder {
  const hour = hourOf(createdAt)
  const weekday = weekdayOf(createdAt)
  const channel = weightedPick(rng, CHANNELS, (value) => profile.channelMix[value])

  const baseCount = weightedPick(rng, [1, 2, 3, 4], (value) => [30, 38, 22, 10][value - 1])
  const itemCount = baseCount + (channel === 'mesa' && rng() < 0.4 ? 1 : 0)
  const candidates = PRODUCT_SEEDS.filter((seed) => productWeight(seed, hour, weekday) > 0)
  const chosen: ProductSeed[] = []
  while (chosen.length < itemCount && chosen.length < candidates.length) {
    const remaining = candidates.filter((seed) => !chosen.includes(seed))
    chosen.push(weightedPick(rng, remaining, (seed) => productWeight(seed, hour, weekday)))
  }

  const items: OrderItem[] = chosen.map((seed) => ({
    productId: seed.id,
    name: seed.name,
    unitPrice: seed.price,
    quantity: weightedPick(rng, [1, 2, 3], (value) => [72, 23, 5][value - 1]),
  }))
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const serviceFee = channel === 'mesa' ? Math.round(subtotal * 0.1) : 0

  const attendant = pick(rng, profile.attendants)
  const history: OrderEvent[] = [{ status: 'novo', at: createdAt, actor: attendant }]
  const preparingAt = createdAt + randInt(rng, 2, 5) * MINUTE + randInt(rng, 0, 59) * 1000
  if (rng() < 0.045) {
    const cancelledAt = createdAt + randInt(rng, 3, 9) * MINUTE
    if (preparingAt < cancelledAt && preparingAt <= now) history.push({ status: 'preparando', at: preparingAt, actor: 'Cozinha' })
    if (cancelledAt <= now) history.push({ status: 'cancelado', at: cancelledAt, actor: profile.manager })
  } else {
    const readyAt = preparingAt + randInt(rng, 7, 15) * MINUTE
    const deliveredAt = readyAt + randInt(rng, 2, 8) * MINUTE
    const steps: OrderEvent[] = [
      { status: 'preparando', at: preparingAt, actor: 'Cozinha' },
      { status: 'pronto', at: readyAt, actor: 'Cozinha' },
      { status: 'entregue', at: deliveredAt, actor: attendant },
    ]
    for (const step of steps) if (step.at <= now) history.push(step)
  }
  const last = history[history.length - 1]

  return {
    unitId: unit.id,
    channel,
    tableNumber: channel === 'mesa' ? randInt(rng, 1, profile.tableCount) : null,
    customerName: channel === 'mesa' && rng() < 0.6 ? null : pick(rng, CUSTOMER_NAMES),
    items,
    subtotal,
    serviceFee,
    total: subtotal + serviceFee,
    payment: weightedPick(rng, PAYMENTS, (value) => PAYMENT_WEIGHTS[value]),
    status: last.status,
    createdAt,
    updatedAt: last.at,
    history,
  }
}

function generateUnitOrders(unit: Unit, now: number): Order[] {
  const profile = UNIT_PROFILES[unit.id]
  const rng = createRng(profile.seed)
  const today = startOfDay(now)
  const opensAt = parseClock(profile.opensAt)
  const lastOrderAt = parseClock(profile.closesAt) - 20 * MINUTE
  const drafts: DraftOrder[] = []

  for (let daysAgo = HISTORY_DAYS - 1; daysAgo >= 1; daysAgo--) {
    const dayStart = today - daysAgo * DAY
    const multiplier = WEEKDAY_MULTIPLIER[weekdayOf(dayStart + 12 * HOUR)]
    const count = Math.round(randInt(rng, profile.dailyOrders[0], profile.dailyOrders[1]) * multiplier)
    for (let index = 0; index < count; index++) {
      drafts.push(buildOrder(rng, unit, profile, sampleTime(rng, dayStart + opensAt, dayStart + lastOrderAt), now))
    }
  }

  // Dia atual: pedidos distribuídos desde a abertura até agora, mais alguns muito recentes
  // para que sempre exista uma fila de pedidos em andamento.
  const windowEnd = now - 40 * MINUTE
  const windowStart = Math.min(today + opensAt, windowEnd - 2 * HOUR)
  const elapsedShare = Math.min(1, Math.max(0, (windowEnd - windowStart) / (lastOrderAt - opensAt)))
  const multiplier = WEEKDAY_MULTIPLIER[weekdayOf(now)]
  const todayCount = Math.max(6, Math.round(randInt(rng, profile.dailyOrders[0], profile.dailyOrders[1]) * multiplier * elapsedShare))
  for (let index = 0; index < todayCount; index++) {
    drafts.push(buildOrder(rng, unit, profile, sampleTime(rng, windowStart, windowEnd), now))
  }
  for (const ageMinutes of profile.recentAges) {
    drafts.push(buildOrder(rng, unit, profile, now - ageMinutes * MINUTE - randInt(rng, 0, 50) * 1000, now))
  }

  drafts.sort((a, b) => a.createdAt - b.createdAt)
  return drafts.map((draft, index) => {
    const number = 1001 + index
    return { ...draft, id: `ord-${profile.code.toLowerCase()}-${number}`, number }
  })
}

function buildProducts(now: number): Product[] {
  return PRODUCT_SEEDS.map((seed) => {
    const createdAt = startOfDay(now) - seed.ageDays * DAY + 10 * HOUR
    return {
      id: seed.id,
      companyId: DEMO_COMPANY.id,
      categoryId: seed.categoryId,
      name: seed.name,
      sku: seed.sku,
      description: seed.description,
      price: seed.price,
      prepTimeMinutes: seed.prepTimeMinutes,
      active: seed.active !== false,
      createdAt,
      updatedAt: createdAt,
    }
  })
}

export function generateDemoData(now: number): AppData {
  return {
    version: 2,
    kind: 'demo',
    currentUserId: DEMO_USER_ID,
    anchorDay: dayKey(now),
    users: DEMO_USERS,
    companies: [{ ...DEMO_COMPANY, createdAt: startOfDay(now) - 210 * DAY }],
    memberships: DEMO_MEMBERSHIPS,
    units: DEMO_UNITS,
    categories: DEMO_CATEGORIES,
    products: buildProducts(now),
    orders: DEMO_UNITS.flatMap((unit) => generateUnitOrders(unit, now)).sort((a, b) => b.createdAt - a.createdAt),
    tabs: [],
  }
}
