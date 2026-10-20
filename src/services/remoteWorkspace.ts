import type { User } from "@supabase/supabase-js"

import type {
  AppData,
  Category,
  Company,
  Membership,
  Order,
  OrderEvent,
  OrderChannel,
  Product,
  ProductInput,
  Unit,
  UserProfile,
  OrderStatus,
  Tab,
  PaymentMethod,
  CashMovement,
  CashSession,
  InventoryItem,
} from "@/types"

import { getSupabaseClient } from "./supabase"

interface MemberRow {
  id: string

  company_id: string

  user_id: string

  role: "owner" | "manager" | "attendant"

  title: string

  status: "active" | "invited" | "suspended"
}

interface MemberUnitRow {
  member_id: string

  unit_id: string
}

interface OrderItemRow {
  product_id: string

  product_name_snapshot: string

  unit_price_cents_snapshot: number | string

  quantity: number
}

interface OrderHistoryRow {
  from_status: "new" | "preparing" | "ready" | "delivered" | "cancelled" | null

  to_status: "new" | "preparing" | "ready" | "delivered" | "cancelled"

  changed_at: string

  changed_by: string
}

interface TabRow {
  id: string

  unit_id: string

  tab_number: number | string

  code: string

  customer_name: string | null

  table_number: number | null

  status: "open" | "closed" | "cancelled"

  opened_at: string

  closed_at: string | null

  tab_orders: { order_id: string }[]
}

const statusToLocal = {
  new: "novo",

  preparing: "preparando",

  ready: "pronto",

  delivered: "entregue",

  cancelled: "cancelado",
} as const

const channelToLocal = {
  counter: "balcao",

  pickup: "retirada",

  table: "mesa",
} as const

function timestamp(value: string): number {
  return new Date(value).getTime()
}

function cents(value: number | string): number {
  return typeof value === "number" ? value : Number(value)
}

function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

export async function loadRemoteWorkspace(user: User): Promise<AppData> {
  const client = getSupabaseClient()

  const [
    membersResult,
    unitsResult,
    categoriesResult,
    productsResult,
    ordersResult,
    tabsResult,
    cashSessionsResult,
    cashMovementsResult,
    inventoryResult,
  ] = await Promise.all([
    client
      .from("company_members")
      .select("id, company_id, user_id, role, title, status")
      .eq("user_id", user.id)
      .eq("status", "active"),

    client
      .from("units")
      .select(
        "id, company_id, name, address, unit_settings(uses_tabs, uses_tables)",
      ),

    client.from("categories").select("id, company_id, name"),

    client
      .from("products")
      .select(
        "id, company_id, category_id, name, sku, description, price_cents, prep_time_minutes, active, created_at, updated_at",
      ),

    client
      .from("orders")
      .select(
        "id, unit_id, order_number, channel, table_number, customer_name, subtotal_cents, service_fee_cents, total_cents, payment_status, status, created_at, updated_at, payments(id, amount_cents, method, payment_refunds(amount_cents)), order_items(product_id, product_name_snapshot, unit_price_cents_snapshot, quantity), order_status_history(from_status, to_status, changed_at, changed_by)",
      ),

    client
      .from("tabs")
      .select(
        "id, unit_id, tab_number, code, customer_name, table_number, status, opened_at, closed_at, tab_orders(order_id)",
      ),

    client
      .from("cash_sessions")
      .select(
        "id, unit_id, opened_by, opened_at, opening_amount_cents, closed_at, closing_amount_cents",
      ),

    client
      .from("cash_movements")
      .select(
        "id, cash_session_id, movement_type, amount_cents, description, created_at",
      ),

    client
      .from("inventory_stock")
      .select("unit_id, product_id, quantity, updated_at"),
  ])

  throwIfError(membersResult.error)

  throwIfError(unitsResult.error)

  throwIfError(categoriesResult.error)

  throwIfError(productsResult.error)

  throwIfError(ordersResult.error)

  throwIfError(tabsResult.error)

  throwIfError(cashSessionsResult.error)

  throwIfError(cashMovementsResult.error)

  throwIfError(inventoryResult.error)

  const members = (membersResult.data ?? []) as MemberRow[]

  const memberIds = members.map((member) => member.id)

  const memberUnitsResult = memberIds.length
    ? await client
        .from("member_units")
        .select("member_id, unit_id")
        .in("member_id", memberIds)
    : { data: [], error: null }

  throwIfError(memberUnitsResult.error)

  const memberUnits = (memberUnitsResult.data ?? []) as MemberUnitRow[]

  const companyIds = [...new Set(members.map((member) => member.company_id))]

  const companiesResult = companyIds.length
    ? await client
        .from("companies")
        .select("id, name, created_at")
        .in("id", companyIds)
    : { data: [], error: null }

  throwIfError(companiesResult.error)

  const userProfile: UserProfile = {
    id: user.id,
    name:
      (user.user_metadata?.name as string | undefined)?.trim() ||
      user.email?.split("@")[0] ||
      "Usuário",
    email: user.email ?? null,
  }

  const companies: Company[] = (companiesResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: timestamp(row.created_at),
  }))

  const memberships: Membership[] = members.map((member) => ({
    id: member.id,

    userId: member.user_id,

    companyId: member.company_id,

    role:
      member.role === "owner"
        ? "proprietario"
        : member.role === "manager"
          ? "gerente"
          : "atendente",

    title: member.title,

    unitIds: memberUnits
      .filter((item) => item.member_id === member.id)
      .map((item) => item.unit_id),
  }))

  const units: Unit[] = (unitsResult.data ?? []).map((row) => {
    const settings = Array.isArray(row.unit_settings)
      ? row.unit_settings[0]
      : row.unit_settings

    return {
      id: row.id,
      companyId: row.company_id,
      name: row.name,
      address: row.address,
      usesTabs: settings?.uses_tabs ?? false,
      usesTables: settings?.uses_tables ?? false,
    }
  })

  const categories: Category[] = (categoriesResult.data ?? []).map((row) => ({
    id: row.id,
    companyId: row.company_id,
    name: row.name,
  }))

  const products: Product[] = (productsResult.data ?? []).map((row) => ({
    id: row.id,

    companyId: row.company_id,

    categoryId: row.category_id,

    name: row.name,

    sku: row.sku,

    description: row.description,

    price: cents(row.price_cents),

    prepTimeMinutes: row.prep_time_minutes,

    active: row.active,

    createdAt: timestamp(row.created_at),

    updatedAt: timestamp(row.updated_at),
  }))

  const orders: Order[] = (ordersResult.data ?? []).map((row) => {
    const itemRows = (row.order_items ?? []) as OrderItemRow[]

    const historyRows = (row.order_status_history ?? []) as OrderHistoryRow[]

    const history: OrderEvent[] = historyRows.map((event) => ({
      status: statusToLocal[event.to_status],

      at: timestamp(event.changed_at),

      actor: event.changed_by,
    }))

    return {
      id: row.id,

      unitId: row.unit_id,

      number: Number(row.order_number),

      channel: channelToLocal[(row.channel as keyof typeof channelToLocal)],

      tableNumber: row.table_number,

      customerName: row.customer_name,

      items: itemRows.map((item) => ({
        productId: item.product_id,
        name: item.product_name_snapshot,
        unitPrice: cents(item.unit_price_cents_snapshot),
        quantity: item.quantity,
      })),

      subtotal: cents(row.subtotal_cents),

      serviceFee: cents(row.service_fee_cents),

      total: cents(row.total_cents),

      paid: (row.payments ?? []).reduce(
        (sum, payment) =>
          sum +
          Number(payment.amount_cents) -
          (payment.payment_refunds ?? []).reduce(
            (inner, refund) => inner + Number(refund.amount_cents),
            0,
          ),
        0,
      ),

      payments: (row.payments ?? []).map((payment) => ({
        id: payment.id,
        amount: Number(payment.amount_cents),
        refunded: (payment.payment_refunds ?? []).reduce(
          (sum, refund) => sum + Number(refund.amount_cents),
          0,
        ),
      })),

      payment:
        row.payments?.[0]?.method === "cash"
          ? "dinheiro"
          : row.payments?.[0]?.method === "credit"
            ? "credito"
            : row.payments?.[0]?.method === "debit"
              ? "debito"
              : row.payments?.[0]?.method === "pix"
                ? "pix"
                : null,

      status: statusToLocal[(row.status as keyof typeof statusToLocal)],

      createdAt: timestamp(row.created_at),

      updatedAt: timestamp(row.updated_at),

      history,
    }
  })

  const tabs: Tab[] = (tabsResult.data as TabRow[] ?? []).map((row) => {
    const orderIds = (row.tab_orders ?? []).map((item) => item.order_id)

    const tabOrders = orders.filter((order) => orderIds.includes(order.id))

    const total = tabOrders.reduce((sum, order) => sum + order.total, 0)

    const paid = tabOrders.reduce(
      (sum, order) =>
        sum +
        Number(
          (
            ordersResult.data?.find((item) => item.id === order.id)?.payments ??
            []
          ).reduce((inner, payment) => inner + Number(payment.amount_cents), 0),
        ),
      0,
    )

    return {
      id: row.id,
      unitId: row.unit_id,
      number: Number(row.tab_number),
      code: row.code,
      customerName: row.customer_name,
      tableNumber: row.table_number,
      status: row.status,
      openedAt: timestamp(row.opened_at),
      closedAt: row.closed_at ? timestamp(row.closed_at) : null,
      orderIds,
      total,
      paid,
      balance: Math.max(0, total - paid),
    }
  })

  for (const tab of tabs) {
    for (const order of orders)
      if (tab.orderIds.includes(order.id)) order.tabId = tab.id
  }

  const cashSessions: CashSession[] = (cashSessionsResult.data ?? []).map(
    (row) => ({
      id: row.id,

      unitId: row.unit_id,

      openedBy: row.opened_by,

      openedAt: timestamp(row.opened_at),

      openingAmount: cents(row.opening_amount_cents),

      closedAt: row.closed_at ? timestamp(row.closed_at) : null,

      closingAmount:
        row.closing_amount_cents === null
          ? null
          : cents(row.closing_amount_cents),
    }),
  )

  const cashMovements: CashMovement[] = (cashMovementsResult.data ?? []).map(
    (row) => ({
      id: row.id,

      cashSessionId: row.cash_session_id,

      type: row.movement_type,

      amount: cents(row.amount_cents),

      description: row.description,

      createdAt: timestamp(row.created_at),
    }),
  )

  const inventory: InventoryItem[] = (inventoryResult.data ?? []).map(
    (row) => ({
      unitId: row.unit_id,

      productId: row.product_id,

      quantity: Number(row.quantity),

      updatedAt: timestamp(row.updated_at),
    }),
  )

  return {
    version: 2,

    kind: "workspace",

    currentUserId: user.id,

    anchorDay: null,

    users: [userProfile],

    companies,

    memberships,

    units,

    categories,

    products,

    orders,

    tabs,

    cashSessions,

    cashMovements,

    inventory,
  }
}

export interface RemoteOnboardingProduct {
  name: string

  price_cents: number

  category_name: string | null

  description: string
}

export async function createInitialRemoteWorkspace(input: {
  companyName: string

  unitName: string

  unitAddress: string

  products: RemoteOnboardingProduct[]
}): Promise<{ companyId: string; unitId: string }> {
  const { data, error } = await getSupabaseClient().rpc(
    "create_initial_workspace",
    {
      p_company_name: input.companyName,

      p_unit_name: input.unitName,

      p_unit_address: input.unitAddress,

      p_products: input.products,
    },
  )

  throwIfError(error)

  const row = Array.isArray(data) ? data[0] : data

  if (!row?.company_id || !row?.unit_id)
    throw new Error("O servidor não retornou a empresa criada.")

  return { companyId: row.company_id, unitId: row.unit_id }
}

export interface RemoteMemberInvitation {
  id: string
  email: string
  role: "owner" | "manager" | "attendant"
  unitIds: string[]
  status: "pending" | "accepted" | "cancelled" | "expired"
  expiresAt: string
}

export async function loadRemoteMemberInvitations(
  companyId: string,
): Promise<RemoteMemberInvitation[]> {
  const { data, error } = await getSupabaseClient()
    .from("member_invitations")
    .select("id, invited_email, role, unit_ids, status, expires_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
  throwIfError(error)
  return ((data ?? []) as Array<{
    id: string
    invited_email: string
    role: "owner" | "manager" | "attendant"
    unit_ids: string[]
    status: RemoteMemberInvitation["status"]
    expires_at: string
  }>).map((row) => ({
    id: row.id,
    email: row.invited_email,
    role: row.role,
    unitIds: row.unit_ids,
    status: row.status,
    expiresAt: row.expires_at,
  }))
}

export async function createRemoteMemberInvitation(input: {
  email: string
  role: "manager" | "attendant"
  unitIds: string[]
}): Promise<{ id: string; token: string; expiresAt: string }> {
  const { data, error } = await getSupabaseClient().rpc(
    "create_member_invitation",
    {
      p_email: input.email,
      p_role: input.role,
      p_unit_ids: input.unitIds,
      p_expires_in_hours: 72,
    },
  )
  throwIfError(error)
  const row = Array.isArray(data) ? data[0] : data
  if (!row?.invitation_id || !row.token || !row.expires_at)
    throw new Error("O servidor não retornou o convite.")
  return {
    id: row.invitation_id,
    token: row.token,
    expiresAt: row.expires_at,
  }
}

export async function cancelRemoteMemberInvitation(
  invitationId: string,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("cancel_member_invitation", {
    p_invitation_id: invitationId,
  })
  throwIfError(error)
}

export async function acceptRemoteMemberInvitation(
  token: string,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc(
    "accept_member_invitation",
    { p_token: token },
  )
  throwIfError(error)
}

const channelToRemote: Record<OrderChannel, "counter" | "pickup" | "table"> = {
  balcao: "counter",

  retirada: "pickup",

  mesa: "table",
}

const statusToRemote: Record<OrderStatus, "new" | "preparing" | "ready" | "delivered" | "cancelled"> =
  {
    novo: "new",

    preparando: "preparing",

    pronto: "ready",

    entregue: "delivered",

    cancelado: "cancelled",
  }

export async function saveRemoteProduct(
  companyId: string,
  input: ProductInput,
  productId: string | null,
  categoryId: string | null,
  sku: string,
): Promise<string> {
  const client = getSupabaseClient()

  let resolvedCategoryId = categoryId

  if (input.categoryName.trim() && !resolvedCategoryId) {
    const categoryResult = await client
      .from("categories")
      .insert({ company_id: companyId, name: input.categoryName.trim() })
      .select("id")
      .single()

    throwIfError(categoryResult.error)

    if (!categoryResult.data)
      throw new Error("A categoria não pôde ser criada.")

    resolvedCategoryId = categoryResult.data.id
  }

  const values = {
    category_id: resolvedCategoryId,
    name: input.name,
    sku,
    description: input.description,
    price_cents: input.price,
    active: input.active,
  }

  if (productId) {
    const result = await client
      .from("products")
      .update(values)
      .eq("id", productId)
      .eq("company_id", companyId)
      .select("id")
      .single()

    throwIfError(result.error)

    if (!result.data) throw new Error("O produto não pôde ser atualizado.")

    return result.data.id
  }

  const result = await client
    .from("products")
    .insert({ ...values, company_id: companyId })
    .select("id")
    .single()

  throwIfError(result.error)

  if (!result.data) throw new Error("O produto não pôde ser criado.")

  return result.data.id
}

export async function setRemoteProductActive(
  productId: string,
  active: boolean,
): Promise<void> {
  const result = await getSupabaseClient()
    .from("products")
    .update({ active })
    .eq("id", productId)

  throwIfError(result.error)
}

export async function createRemoteOrder(input: {
  unitId: string

  channel: OrderChannel

  items: { productId: string; quantity: number }[]

  tableNumber: number | null

  customerName: string | null
}): Promise<string> {
  const result = await getSupabaseClient().rpc("create_order", {
    p_unit_id: input.unitId,

    p_channel: channelToRemote[input.channel],

    p_items: input.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
    })),

    p_table_number: input.tableNumber,

    p_customer_name: input.customerName,
  })

  throwIfError(result.error)

  if (!result.data) throw new Error("O servidor não retornou o pedido criado.")

  return result.data as string
}

export async function openRemoteTab(input: {
  unitId: string
  code: string | null
  customerName: string | null
  tableNumber: number | null
}): Promise<string> {
  const result = await getSupabaseClient().rpc("open_tab", {
    p_unit_id: input.unitId,
    p_code: input.code,
    p_customer_name: input.customerName,
    p_table_number: input.tableNumber,
  })

  throwIfError(result.error)

  if (!result.data) throw new Error("O servidor não retornou a comanda criada.")

  return result.data as string
}

export async function attachRemoteOrderToTab(
  tabId: string,
  orderId: string,
): Promise<void> {
  const result = await getSupabaseClient().rpc("attach_order_to_tab", {
    p_tab_id: tabId,
    p_order_id: orderId,
  })

  throwIfError(result.error)
}

export async function recordRemoteTabPayment(
  tabId: string,
  method: PaymentMethod,
  amountCents: number,
  receivedCents: number,
): Promise<void> {
  const remoteMethod = {
    dinheiro: "cash",
    pix: "pix",
    credito: "credit",
    debito: "debit",
  }[method]

  const result = await getSupabaseClient().rpc("record_tab_payment", {
    p_tab_id: tabId,
    p_method: remoteMethod,
    p_amount_cents: amountCents,
    p_received_cents: receivedCents,
  })

  throwIfError(result.error)
}

export async function closeRemoteTab(tabId: string): Promise<void> {
  const result = await getSupabaseClient().rpc("close_tab", { p_tab_id: tabId })

  throwIfError(result.error)
}

export async function recordRemotePaymentRefund(
  paymentId: string,
  amountCents: number,
  reason: string,
): Promise<void> {
  const result = await getSupabaseClient().rpc("record_payment_refund", {
    p_payment_id: paymentId,
    p_amount_cents: amountCents,
    p_reason: reason,
  })

  throwIfError(result.error)
}

export async function manageRemoteCompanyMember(
  memberId: string,
  role: "owner" | "manager" | "attendant",
  status: "active" | "suspended",
  title: string,
): Promise<void> {
  const result = await getSupabaseClient().rpc("manage_company_member", {
    p_member_id: memberId,
    p_role: role,
    p_status: status,
    p_title: title,
  })

  throwIfError(result.error)
}

export async function updateRemoteUnitFeatures(
  unitId: string,
  usesTabs: boolean,
  usesTables: boolean,
): Promise<void> {
  const result = await getSupabaseClient().rpc("update_unit_features", {
    p_unit_id: unitId,
    p_uses_tabs: usesTabs,
    p_uses_tables: usesTables,
  })

  throwIfError(result.error)
}

export async function transitionRemoteOrder(
  orderId: string,
  status: OrderStatus,
): Promise<void> {
  const result = await getSupabaseClient().rpc("transition_order", {
    p_order_id: orderId,
    p_next_status: statusToRemote[status],
    p_reason: null,
  })

  throwIfError(result.error)
}

export async function openRemoteCashSession(
  unitId: string,
  openingAmountCents: number,
): Promise<void> {
  const result = await getSupabaseClient().rpc("open_cash_session", {
    p_unit_id: unitId,
    p_opening_amount_cents: openingAmountCents,
  })

  throwIfError(result.error)
}

export async function recordRemoteCashMovement(
  sessionId: string,
  type: string,
  amountCents: number,
  description: string,
): Promise<void> {
  const result = await getSupabaseClient().rpc("record_cash_movement", {
    p_cash_session_id: sessionId,
    p_movement_type: type,
    p_amount_cents: amountCents,
    p_description: description,
  })

  throwIfError(result.error)
}

export async function closeRemoteCashSession(
  sessionId: string,
  closingAmountCents: number,
): Promise<void> {
  const result = await getSupabaseClient().rpc("close_cash_session", {
    p_cash_session_id: sessionId,
    p_closing_amount_cents: closingAmountCents,
  })

  throwIfError(result.error)
}

export async function adjustRemoteInventory(
  unitId: string,
  productId: string,
  quantityDelta: number,
  movementType: string,
  reason: string,
): Promise<void> {
  const result = await getSupabaseClient().rpc("adjust_inventory", {
    p_unit_id: unitId,
    p_product_id: productId,
    p_quantity_delta: quantityDelta,
    p_movement_type: movementType,
    p_reason: reason,
  })

  throwIfError(result.error)
}
