import type { AppData, Category, Membership, Order, Product, Session, Unit, UserProfile } from '@/types'
import { generateDemoData } from '@/data/generate'
import { DAY, dayKey, daysBetweenKeys } from '@/lib/date'
import { STORAGE_KEYS, readText } from './storage'

// Carregamento e migração dos dois conjuntos de dados:
// - workspace: dados reais do usuário (começa vazio, sem nada fictício);
// - demo: empresa fictícia, gerada somente quando o usuário abre a demonstração.

export class DataLoadError extends Error {}

export function emptyWorkspace(): AppData {
  return {
    version: 2,
    kind: 'workspace',
    currentUserId: null,
    anchorDay: null,
    users: [],
    companies: [],
    memberships: [],
    units: [],
    categories: [],
    products: [],
    orders: [],
    tabs: [],
  }
}

function isAppData(value: unknown, kind: AppData['kind']): value is AppData {
  if (typeof value !== 'object' || value === null) return false
  const data = value as Partial<AppData>
  return (
    data.version === 2 &&
    data.kind === kind &&
    Array.isArray(data.users) &&
    Array.isArray(data.companies) &&
    Array.isArray(data.memberships) &&
    Array.isArray(data.units) &&
    Array.isArray(data.categories) &&
    Array.isArray(data.products) &&
    Array.isArray(data.orders)
  )
}

function parseStored(key: string, kind: AppData['kind']): AppData | null {
  const raw = readText(key)
  if (raw === null) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new DataLoadError('Os dados salvos neste navegador estão corrompidos e não puderam ser lidos.')
  }
  if (!isAppData(parsed, kind)) throw new DataLoadError('Os dados salvos neste navegador têm um formato inesperado.')
  return { ...parsed, tabs: Array.isArray(parsed.tabs) ? parsed.tabs : [] }
}

/** Dados da empresa do usuário. Lança DataLoadError se estiverem ilegíveis (nunca os substitui sozinho). */
export function loadWorkspace(): AppData {
  return parseStored(STORAGE_KEYS.workspace, 'workspace') ?? emptyWorkspace()
}

export function createDemoData(now: number = Date.now()): AppData {
  return generateDemoData(now)
}

/**
 * Desloca o histórico fictício em dias inteiros para acompanhar a data atual,
 * preservando as alterações feitas durante a demonstração.
 */
export function rebaseDemoData(data: AppData, now: number): AppData {
  if (data.kind !== 'demo' || !data.anchorDay) return data
  const deltaDays = daysBetweenKeys(data.anchorDay, dayKey(now))
  if (deltaDays <= 0) return data
  const shift = deltaDays * DAY
  return {
    ...data,
    anchorDay: dayKey(now),
    orders: data.orders.map((order) => ({
      ...order,
      createdAt: order.createdAt + shift,
      updatedAt: order.updatedAt + shift,
      history: order.history.map((event) => ({ ...event, at: event.at + shift })),
    })),
    tabs: data.tabs.map((tab) => ({ ...tab, openedAt: tab.openedAt + shift, closedAt: tab.closedAt ? tab.closedAt + shift : null })),
    products: data.products.map((product) => ({ ...product, createdAt: product.createdAt + shift, updatedAt: product.updatedAt + shift })),
  }
}

// ---------------------------------------------------------------------------
// Migração da versão 1
// Na v1 todo o conteúdo era a empresa fictícia Casa Aurora. Por isso ele é movido para a
// DEMONSTRAÇÃO (preservando as alterações feitas). A chave original v1 é mantida intacta.
// ---------------------------------------------------------------------------

interface LegacyUser {
  id: string
  companyId: string
  name: string
  email?: string
  role: Membership['role']
  jobTitle?: string
  unitIds: string[]
}

interface LegacyUnit {
  id: string
  companyId: string
  name: string
  address?: string
  city?: string
}

interface LegacyData {
  version: 1
  anchorDay: string
  companies: { id: string; name: string }[]
  units: LegacyUnit[]
  users: LegacyUser[]
  categories: Category[]
  products: Product[]
  orders: Order[]
}

function isLegacyData(value: unknown): value is LegacyData {
  if (typeof value !== 'object' || value === null) return false
  const data = value as Partial<LegacyData>
  return data.version === 1 && Array.isArray(data.companies) && Array.isArray(data.units) && Array.isArray(data.users) && Array.isArray(data.products) && Array.isArray(data.orders)
}

export function migrateLegacyV1(raw: string, now: number): AppData | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isLegacyData(parsed)) return null
  const users: UserProfile[] = parsed.users.map((user) => ({ id: user.id, name: user.name, email: null }))
  const memberships: Membership[] = parsed.users.map((user) => ({
    id: `mbr-${user.id}`,
    userId: user.id,
    companyId: user.companyId,
    role: user.role,
    title: user.jobTitle ?? '',
    unitIds: user.unitIds,
  }))
  const units: Unit[] = parsed.units.map((unit) => ({
    id: unit.id,
    companyId: unit.companyId,
    name: unit.name,
    address: [unit.address, unit.city].filter(Boolean).join(' · '),
  }))
  const owner = memberships.find((membership) => membership.role === 'proprietario') ?? memberships[0]
  const migrated: AppData = {
    version: 2,
    kind: 'demo',
    currentUserId: owner?.userId ?? null,
    anchorDay: parsed.anchorDay,
    users,
    companies: parsed.companies.map((company) => ({ id: company.id, name: company.name, createdAt: now })),
    memberships,
    units,
    categories: parsed.categories,
    products: parsed.products,
    orders: parsed.orders,
    tabs: [],
  }
  return rebaseDemoData(migrated, now)
}

export interface DemoLoadResult {
  data: AppData | null
  migratedFromLegacy: boolean
  /** A demonstração salva estava ilegível; foi ignorada (o conteúdo bruto continua guardado). */
  unreadable: boolean
}

/** Carrega a demonstração, se existir. Nunca cria dados fictícios por conta própria. */
export function loadDemo(now: number): DemoLoadResult {
  try {
    const stored = parseStored(STORAGE_KEYS.demo, 'demo')
    if (stored) return { data: rebaseDemoData(stored, now), migratedFromLegacy: false, unreadable: false }
  } catch {
    return { data: null, migratedFromLegacy: false, unreadable: true }
  }
  const legacy = readText(STORAGE_KEYS.legacyData)
  if (legacy !== null) {
    const migrated = migrateLegacyV1(legacy, now)
    if (migrated) return { data: migrated, migratedFromLegacy: true, unreadable: false }
  }
  return { data: null, migratedFromLegacy: false, unreadable: false }
}

export function loadSession(): Session | null {
  const raw = readText(STORAGE_KEYS.session)
  if (raw === null) return null
  try {
    const value = JSON.parse(raw) as Partial<Session>
    if ((value.kind !== 'workspace' && value.kind !== 'demo') || typeof value.userId !== 'string' || typeof value.companyId !== 'string' || typeof value.unitId !== 'string') return null
    return { kind: value.kind, userId: value.userId, companyId: value.companyId, unitId: value.unitId, startedAt: Number(value.startedAt) || Date.now() }
  } catch {
    return null
  }
}

export function hasLegacyData(): boolean {
  return readText(STORAGE_KEYS.legacyData) !== null
}
