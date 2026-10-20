// Tipos de domínio do MesaFlow.
//
// Há dois conjuntos de dados totalmente separados (ver docs/autenticacao-e-dados.md):
// - 'workspace': dados reais cadastrados pelo usuário neste navegador;
// - 'demo': empresa fictícia de demonstração, gerada apenas quando solicitada.

export type ID = string
/** Instante em milissegundos desde a época Unix. */
export type Timestamp = number
/** Valores monetários são sempre armazenados em centavos para evitar erros de arredondamento. */
export type Cents = number

export type DataKind = "workspace" | "demo"

export interface Company {
  id: ID
  name: string
  createdAt: Timestamp
}

export interface Unit {
  id: ID
  companyId: ID
  name: string
  address: string
  usesTabs?: boolean
  usesTables?: boolean
}

export type Role = "proprietario" | "gerente" | "atendente"

export type Permission = "orders:view" | "orders:create" | "orders:update" | "orders:cancel" | "products:view" | "products:edit" | "settings:manage" | "inventory:manage" | "cash:manage" | "payments:record" | "team:manage"

/** Pessoa usuária. Hoje é um perfil local, sem verificação; no futuro virá do provedor de autenticação. */
export interface UserProfile {
  id: ID
  name: string
  email: string | null
}

/** Vínculo entre uma pessoa e uma empresa. Define quais empresas e unidades ela enxerga. */
export interface Membership {
  id: ID
  userId: ID
  companyId: ID
  role: Role
  title: string
  unitIds: ID[]
}

export interface Category {
  id: ID
  companyId: ID
  name: string
}

export interface Product {
  id: ID
  companyId: ID
  categoryId: ID | null
  name: string
  sku: string
  description: string
  price: Cents
  /** Mantido para compatibilidade; não é editado nesta versão. */
  prepTimeMinutes: number | null
  active: boolean
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface ProductInput {
  name: string
  /** Nome da categoria; vazio significa "sem categoria". Categorias novas são criadas ao salvar. */
  categoryName: string
  description: string
  price: Cents
  active: boolean
}

export type OrderStatus = "novo" | "preparando" | "pronto" | "entregue" | "cancelado"
export type OrderChannel = "balcao" | "retirada" | "mesa"
export type PaymentMethod = "pix" | "credito" | "debito" | "dinheiro"

export interface Tab {
  id: ID
  unitId: ID
  number: number
  code: string
  customerName: string | null
  tableNumber: number | null
  status: "open" | "closed" | "cancelled"
  openedAt: Timestamp
  closedAt: Timestamp | null
  orderIds: ID[]
  total: Cents
  paid: Cents
  balance: Cents
}

export interface CashSession {
  id: ID
  unitId: ID
  openedBy: ID
  openedAt: Timestamp
  openingAmount: Cents
  closedAt: Timestamp | null
  closingAmount: Cents | null
}

export interface CashMovement {
  id: ID
  cashSessionId: ID
  type: string
  amount: Cents
  description: string
  createdAt: Timestamp
}

export interface InventoryItem {
  unitId: ID
  productId: ID
  quantity: number
  updatedAt: Timestamp
}

export interface OrderItem {
  productId: ID
  /** Nome e preço são copiados no momento do pedido para preservar o histórico. */
  name: string
  unitPrice: Cents
  quantity: number
}

export interface OrderEvent {
  status: OrderStatus
  at: Timestamp
  actor: string
}

export interface Order {
  id: ID
  unitId: ID
  number: number
  channel: OrderChannel
  tableNumber: number | null
  customerName: string | null
  items: OrderItem[]
  subtotal: Cents
  serviceFee: Cents
  total: Cents
  paid?: Cents
  payments?: { id: ID; amount: Cents; refunded: Cents }[]
  payment: PaymentMethod | null
  status: OrderStatus
  createdAt: Timestamp
  updatedAt: Timestamp
  history: OrderEvent[]
  tabId?: ID | null
}

export interface AppData {
  version: 2
  kind: DataKind
  /** Pessoa "autenticada" neste conjunto de dados (perfil local, sem verificação). */
  currentUserId: ID | null
  /** Somente demonstração: dia (AAAA-MM-DD) ao qual o histórico fictício está ancorado. */
  anchorDay: string | null
  users: UserProfile[]
  companies: Company[]
  memberships: Membership[]
  units: Unit[]
  categories: Category[]
  products: Product[]
  orders: Order[]
  tabs: Tab[]
  cashSessions?: CashSession[]
  cashMovements?: CashMovement[]
  inventory?: InventoryItem[]
}

/** Sessão local, SEM autenticação real: não há senha, token nem validação em servidor. */
export interface Session {
  kind: DataKind
  userId: ID
  companyId: ID
  unitId: ID
  startedAt: Timestamp
}
