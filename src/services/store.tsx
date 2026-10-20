import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react"
import type {
  AppData,
  Company,
  DataKind,
  Membership,
  OrderStatus,
  Permission,
  Product,
  ProductInput,
  Session,
  Unit,
  UserProfile,
  Order,
  Tab,
  PaymentMethod,
} from "@/types"
import {
  createDemoData,
  DataLoadError,
  emptyWorkspace,
  hasLegacyData,
  loadDemo,
  loadSession,
  loadWorkspace,
} from "./datasets"
import {
  createSession,
  findMembership,
  getAccessibleUnits,
  getCurrentUser,
  hasPermission,
  validateSession,
} from "./auth"
import {
  addUnit,
  createCompany,
  createLocalUser,
  resolveCategory,
  validateCompanyName,
  type NewCompanyInput,
  type UnitFormValues,
} from "./company"
import {
  buildNewOrder,
  isValidTransition,
  NewOrderError,
  OrderTransitionError,
  transitionOrder,
  type NewOrderInput,
} from "./orders"
import { createProduct, updateProduct } from "./products"
import {
  STORAGE_KEYS,
  backupKey,
  downloadText,
  isStorageAvailable,
  readText,
  removeKey,
  writeJSON,
} from "./storage"
import {
  getAuthSession,
  isSupabaseAuthAvailable,
  signOut as signOutSupabase,
  subscribeToAuthChanges,
} from "./supabaseAuth"
import {
  adjustRemoteInventory,
  attachRemoteOrderToTab,
  closeRemoteCashSession,
  closeRemoteTab,
  createInitialRemoteWorkspace,
  createRemoteOrder,
  loadRemoteWorkspace,
  manageRemoteCompanyMember,
  openRemoteCashSession,
  openRemoteTab,
  recordRemoteCashMovement,
  recordRemotePaymentRefund,
  recordRemoteTabPayment,
  saveRemoteProduct,
  setRemoteProductActive,
  transitionRemoteOrder,
  updateRemoteUnitFeatures,
} from "./remoteWorkspace"

function remoteErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : ""
  console.error("[MesaFlow] falha ao carregar workspace remoto", error)
  if (
    /schema cache|relation .* does not exist|could not find the table/i.test(
      message,
    )
  )
    return "Não conseguimos carregar os dados da sua empresa neste ambiente."
  if (/JWT|token|session|unauthorized|not authenticated/i.test(message))
    return "Sua sessão expirou. Entre novamente."
  if (/network|fetch|failed to fetch|timeout/i.test(message))
    return "Não foi possível conectar ao serviço de dados."
  return "Não foi possível carregar sua empresa agora."
}

// Estado global. A regra de negócio fica nos serviços (auth, company, orders, products);
// aqui só coordenamos estado e persistência.
//
// ISOLAMENTO: `workspace` (dados reais) e `demo` (fictícios) são objetos separados,
// gravados em chaves separadas. Nenhuma ação da demonstração escreve em `workspace`.

type Status = "loading" | "ready" | "error"
type ErrorKind = "local-data" | "remote"

interface State {
  status: Status
  errorMessage: string | null
  workspace: AppData
  demo: AppData | null
  session: Session | null
  authenticated: boolean
  storageAvailable: boolean
  legacyPresent: boolean
  demoUnreadable: boolean
  errorKind: ErrorKind | null
}

type Action = {
  type: "hydrated"
  state: Omit<State, "status" | "errorMessage">
} | {
  type: "failed"
  message: string
  state: Omit<State, "status" | "errorMessage">
} | {
  type: "patch"
  patch: Partial<Pick<State, "workspace" | "demo" | "session" | "authenticated" | "demoUnreadable" | "status" | "errorMessage">>
} | { type: "storageFailed" }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "hydrated":
      return { ...action.state, status: "ready", errorMessage: null }
    case "failed":
      return { ...action.state, status: "error", errorMessage: action.message }
    case "patch":
      return { ...state, ...action.patch }
    case "storageFailed":
      return { ...state, storageAvailable: false }
  }
}

export type ActionResult = { ok: true } | { ok: false; error: string }
export type AsyncActionResult = Promise<ActionResult>

export interface ActiveContext {
  kind: DataKind
  isDemo: boolean
  data: AppData
  user: UserProfile
  membership: Membership
  company: Company
  unit: Unit
  units: Unit[]
}

interface StoreValue {
  status: Status
  errorMessage: string | null
  storageAvailable: boolean
  legacyPresent: boolean
  demoUnreadable: boolean
  errorKind: ErrorKind | null
  supabaseConfigured: boolean
  /** Dados reais do usuário (usados pela tela de acesso e pela configuração inicial). */
  workspace: AppData
  session: Session | null
  authenticated: boolean
  active: ActiveContext | null
  can: (permission: Permission) => boolean
  createLocalUser: (name: string) => ActionResult
  createCompany: (
    input: NewCompanyInput,
  ) => ActionResult & { companyId?: string }
  createRemoteCompany: (
    input: NewCompanyInput,
  ) => Promise<ActionResult & { companyId?: string }>
  enterCompany: (companyId: string) => ActionResult
  startDemo: () => ActionResult
  signOut: () => void
  switchUnit: (unitId: string) => ActionResult
  changeOrderStatus: (
    orderId: string,
    status: OrderStatus,
  ) => ActionResult | Promise<ActionResult>
  createOrder: (
    input: NewOrderInput,
  ) => ActionResult & { order?: Order } | Promise<ActionResult & {
    order?: Order
  }>
  openTab: (
    code: string | null,
    customerName: string | null,
    tableNumber: number | null,
  ) => Promise<ActionResult & { tab?: Tab }>
  addOrderToTab: (
    tabId: string,
    input: NewOrderInput,
  ) => Promise<ActionResult & { order?: Order }>
  payTab: (
    tabId: string,
    method: PaymentMethod,
    amount: number,
    received: number,
  ) => Promise<ActionResult>
  closeTab: (tabId: string) => Promise<ActionResult>
  recordPaymentRefund: (
    orderId: string,
    amount: number,
    reason: string,
  ) => Promise<ActionResult>
  manageMember: (
    memberId: string,
    role: "owner" | "manager" | "attendant",
    status: "active" | "suspended",
    title: string,
  ) => Promise<ActionResult>
  saveProduct: (
    input: ProductInput,
    productId: string | null,
  ) => ActionResult & { product?: Product } | Promise<ActionResult & {
    product?: Product
  }>
  setProductActive: (
    productId: string,
    active: boolean,
  ) => ActionResult | Promise<ActionResult>
  updateCompanyName: (name: string) => ActionResult
  saveUnit: (values: UnitFormValues, unitId: string | null) => ActionResult
  updateUnitFeatures: (
    unitId: string,
    usesTabs: boolean,
    usesTables: boolean,
  ) => Promise<ActionResult>
  openCashSession: (openingAmount: number) => Promise<ActionResult>
  recordCashMovement: (
    sessionId: string,
    type: string,
    amount: number,
    description: string,
  ) => Promise<ActionResult>
  closeCashSession: (sessionId: string, amount: number) => Promise<ActionResult>
  adjustInventory: (
    productId: string,
    quantityDelta: number,
    movementType: string,
    reason: string,
  ) => Promise<ActionResult>
  resetDemo: () => ActionResult
  exportActiveData: () => void
  downloadStoredWorkspace: () => void
  downloadLegacyData: () => void
  recoverWorkspace: () => void
  retryLoad: () => void
}

const StoreContext = createContext<StoreValue | null>(null)

const INITIAL_STATE: State = {
  status: "loading",
  errorMessage: null,
  workspace: emptyWorkspace(),
  demo: null,
  session: null,
  storageAvailable: true,
  legacyPresent: false,
  demoUnreadable: false,
  authenticated: false,
  errorKind: null,
}

function resolveActive(state: State): ActiveContext | null {
  const { session } = state
  if (!session) return null
  const data = session.kind === "demo" ? state.demo : state.workspace
  if (!data) return null
  const user = getCurrentUser(data)
  const membership = user
    ? findMembership(data, user.id, session.companyId)
    : null
  const company = data.companies.find((item) => item.id === session.companyId)
  const unit = data.units.find((item) => item.id === session.unitId)
  if (!user || !membership || !company || !unit) return null
  return {
    kind: session.kind,
    isDemo: session.kind === "demo",
    data,
    user,
    membership,
    company,
    unit,
    units: getAccessibleUnits(data, membership),
  }
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    const storageAvailable = isStorageAvailable()
    if (isSupabaseAuthAvailable()) {
      let mounted = true
      const hydrateRemote = async () => {
        try {
          const authSession = await getAuthSession()
          if (!mounted) return
          if (!authSession?.user) {
            dispatch({
              type: "hydrated",
              state: {
                demo: null,
                storageAvailable,
                legacyPresent: hasLegacyData(),
                demoUnreadable: false,
                workspace: emptyWorkspace(),
                session: null,
                authenticated: false,
                errorKind: null,
              },
            })
            return
          }
          const workspace = await loadRemoteWorkspace(authSession.user)
          if (!mounted) return
          const firstCompany = workspace.companies[0]
          const membership = firstCompany
            ? findMembership(workspace, authSession.user.id, firstCompany.id)
            : null
          const firstUnit = membership
            ? getAccessibleUnits(workspace, membership)[0]
            : undefined
          const session =
            firstCompany && firstUnit
              ? createSession(
                  workspace,
                  authSession.user.id,
                  firstCompany.id,
                  firstUnit.id,
                  Date.now(),
                )
              : null
          dispatch({
            type: "hydrated",
            state: {
              demo: null,
              storageAvailable,
              legacyPresent: hasLegacyData(),
              demoUnreadable: false,
              workspace,
              session,
              authenticated: true,
              errorKind: null,
            },
          })
        } catch (error) {
          if (mounted)
            dispatch({
              type: "failed",
              message: remoteErrorMessage(error),
              state: {
                demo: null,
                storageAvailable,
                legacyPresent: hasLegacyData(),
                demoUnreadable: false,
                workspace: emptyWorkspace(),
                session: null,
                authenticated: true,
                errorKind: "remote",
              },
            })
        }
      }
      void hydrateRemote()
      const subscription = subscribeToAuthChanges((_event, authSession) => {
        if (!authSession?.user) {
          dispatch({
            type: "patch",
            patch: {
              workspace: emptyWorkspace(),
              session: null,
              authenticated: false,
              status: "ready",
              errorMessage: null,
            },
          })
          return
        }
        void hydrateRemote()
      })
      return () => {
        mounted = false
        subscription.unsubscribe()
      }
    }
    const now = Date.now()
    const demoResult = loadDemo(now)
    const base = {
      demo: demoResult.data,
      storageAvailable,
      legacyPresent: hasLegacyData(),
      demoUnreadable: demoResult.unreadable,
      errorKind: null as ErrorKind | null,
    }
    try {
      const workspace = loadWorkspace()
      const stored = loadSession()
      const session =
        stored?.kind === "demo"
          ? validateSession(demoResult.data, stored)
          : validateSession(workspace, stored)
      dispatch({
        type: "hydrated",
        state: { ...base, workspace, session, authenticated: false },
      })
    } catch (error) {
      // Dados da empresa ilegíveis: NÃO substituímos nada automaticamente.
      const message =
        error instanceof DataLoadError
          ? error.message
          : "Não foi possível carregar os dados."
      dispatch({
        type: "failed",
        message,
        state: {
          ...base,
          workspace: emptyWorkspace(),
          session: null,
          authenticated: false,
          errorKind: "local-data",
        },
      })
    }
  }, [])

  // Persistência: cada conjunto grava somente na sua chave.
  useEffect(() => {
    if (
      state.status !== "ready" ||
      !state.storageAvailable ||
      isSupabaseAuthAvailable()
    )
      return
    if (!writeJSON(STORAGE_KEYS.workspace, state.workspace))
      dispatch({ type: "storageFailed" })
  }, [state.workspace, state.status, state.storageAvailable])

  useEffect(() => {
    if (state.status === "loading" || !state.demo || !state.storageAvailable)
      return
    if (!writeJSON(STORAGE_KEYS.demo, state.demo))
      dispatch({ type: "storageFailed" })
  }, [state.demo, state.status, state.storageAvailable])

  useEffect(() => {
    if (state.status !== "ready" || isSupabaseAuthAvailable()) return
    if (state.session) writeJSON(STORAGE_KEYS.session, state.session)
    else removeKey(STORAGE_KEYS.session)
  }, [state.session, state.status])

  /** Atualiza a referência imediatamente para que ações consecutivas vejam o estado mais recente. */
  const patch = useCallback(
    (
      next: Partial<Pick<State, "workspace" | "demo" | "session" | "authenticated" | "demoUnreadable" | "status" | "errorMessage" | "errorKind">>,
    ) => {
      stateRef.current = { ...stateRef.current, ...next }
      dispatch({ type: "patch", patch: next })
    },
    [],
  )

  const commitActive = useCallback(
    (kind: DataKind, data: AppData) =>
      patch(kind === "demo" ? { demo: data } : { workspace: data }),
    [patch],
  )

  const getActive = useCallback(() => resolveActive(stateRef.current), [])

  const createLocalUserAction = useCallback(
    (name: string): ActionResult => {
      if (isSupabaseAuthAvailable())
        return { ok: false, error: "Use o acesso por e-mail para entrar." }
      const clean = name.trim()
      if (clean.length < 2)
        return {
          ok: false,
          error: "Informe seu nome com pelo menos 2 caracteres.",
        }
      if (clean.length > 60)
        return { ok: false, error: "Use no máximo 60 caracteres." }
      if (stateRef.current.workspace.currentUserId)
        return { ok: false, error: "Já existe um perfil neste navegador." }
      patch({ workspace: createLocalUser(stateRef.current.workspace, clean) })
      return { ok: true }
    },
    [patch],
  )

  const createRemoteCompanyAction = useCallback(
    async (input: NewCompanyInput): Promise<ActionResult & {
      companyId?: string
    }> => {
      if (!isSupabaseAuthAvailable())
        return { ok: false, error: "Supabase não está configurado." }
      const error = validateCompanyName(input.companyName)
      if (error) return { ok: false, error }
      try {
        const result = await createInitialRemoteWorkspace({
          companyName: input.companyName,
          unitName: input.unit.name,
          unitAddress: input.unit.address,
          products: input.products.map((product) => ({
            name: product.name,
            price_cents: product.price,
            category_name: product.categoryName || null,
            description: product.description,
          })),
        })
        const authSession = await getAuthSession()
        if (authSession?.user) {
          const workspace = await loadRemoteWorkspace(authSession.user)
          patch({
            workspace,
            session: createSession(
              workspace,
              authSession.user.id,
              result.companyId,
              result.unitId,
              Date.now(),
            ),
          })
        }
        return { ok: true, companyId: result.companyId }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível criar a empresa.",
        }
      }
    },
    [patch],
  )

  const createCompanyAction = useCallback(
    (input: NewCompanyInput): ActionResult & { companyId?: string } => {
      const error = validateCompanyName(input.companyName)
      if (error) return { ok: false, error }
      try {
        const result = createCompany(
          stateRef.current.workspace,
          input,
          Date.now(),
        )
        patch({ workspace: result.data })
        return { ok: true, companyId: result.companyId }
      } catch (exception) {
        return {
          ok: false,
          error:
            exception instanceof Error
              ? exception.message
              : "Não foi possível criar a empresa.",
        }
      }
    },
    [patch],
  )

  const enterCompany = useCallback(
    (companyId: string): ActionResult => {
      const { workspace } = stateRef.current
      if (!workspace.currentUserId)
        return { ok: false, error: "Nenhum perfil neste navegador." }
      const session = createSession(
        workspace,
        workspace.currentUserId,
        companyId,
        null,
        Date.now(),
      )
      if (!session)
        return {
          ok: false,
          error:
            "Você não tem vínculo com esta empresa ou ela não tem unidades.",
        }
      patch({ session })
      return { ok: true }
    },
    [patch],
  )

  const startDemo = useCallback((): ActionResult => {
    let demo = stateRef.current.demo
    if (!demo) {
      // Se a demonstração salva estava ilegível, guarda uma cópia antes de criar outra.
      if (stateRef.current.demoUnreadable)
        backupKey(STORAGE_KEYS.demo, Date.now())
      demo = createDemoData(Date.now())
    }
    const session =
      demo.currentUserId && demo.companies[0]
        ? createSession(
            demo,
            demo.currentUserId,
            demo.companies[0].id,
            null,
            Date.now(),
          )
        : null
    if (!session)
      return { ok: false, error: "Não foi possível abrir a demonstração." }
    patch({ demo, session, demoUnreadable: false })
    return { ok: true }
  }, [patch])

  const signOut = useCallback(() => {
    if (isSupabaseAuthAvailable()) void signOutSupabase()
    patch({
      session: null,
      authenticated: false,
      workspace: isSupabaseAuthAvailable()
        ? emptyWorkspace()
        : stateRef.current.workspace,
      status: "ready",
      errorMessage: null,
      errorKind: null,
    })
  }, [patch])

  const switchUnit = useCallback(
    (unitId: string): ActionResult => {
      const active = getActive()
      const session = stateRef.current.session
      if (!active || !session) return { ok: false, error: "Sessão encerrada." }
      if (!active.membership.unitIds.includes(unitId))
        return { ok: false, error: "Você não tem acesso a esta unidade." }
      patch({ session: { ...session, unitId } })
      return { ok: true }
    },
    [getActive, patch],
  )

  const changeOrderStatus = useCallback(
    (
      orderId: string,
      status: OrderStatus,
    ): ActionResult | Promise<ActionResult> => {
      const active = getActive()
      if (!active) return { ok: false, error: "Sessão encerrada." }
      if (
        !hasPermission(
          active.membership,
          status === "cancelado" ? "orders:cancel" : "orders:update",
        )
      )
        return {
          ok: false,
          error: "Seu perfil não tem permissão para esta ação.",
        }
      const order = active.data.orders.find(
        (item) => item.id === orderId && item.unitId === active.unit.id,
      )
      if (!order)
        return { ok: false, error: "Pedido não encontrado nesta unidade." }
      if (!isValidTransition(order.status, status))
        return {
          ok: false,
          error: "Esta alteração não é permitida para o pedido.",
        }
      if (!active.isDemo) {
        return transitionRemoteOrder(orderId, status)
          .then(async () => {
            const authSession = await getAuthSession()
            if (authSession?.user)
              patch({ workspace: await loadRemoteWorkspace(authSession.user) })
            return { ok: true as const }
          })
          .catch((error) => ({
            ok: false as const,
            error:
              error instanceof Error
                ? error.message
                : "Não foi possível alterar o pedido.",
          }))
      }
      try {
        const updated = transitionOrder(
          order,
          status,
          active.user.name,
          Date.now(),
        )
        commitActive(active.kind, {
          ...active.data,
          orders: active.data.orders.map((item) =>
            item.id === orderId ? updated : item,
          ),
        })
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof OrderTransitionError
              ? error.message
              : "Não foi possível alterar o pedido.",
        }
      }
    },
    [commitActive, getActive],
  )

  const createOrderAction = useCallback(
    (input: NewOrderInput): ActionResult & {
      order?: Order
    } | Promise<ActionResult & { order?: Order }> => {
      const active = getActive()
      if (!active) return { ok: false, error: "Sessão encerrada." }
      if (!hasPermission(active.membership, "orders:create"))
        return { ok: false, error: "Seu perfil não pode registrar pedidos." }
      if (!active.isDemo) {
        return createRemoteOrder({
          unitId: active.unit.id,
          channel: input.channel,
          items: input.items,
          tableNumber: input.tableNumber,
          customerName: input.customerName,
        })
          .then(async (orderId) => {
            const authSession = await getAuthSession()
            if (!authSession?.user)
              return { ok: false as const, error: "Sessão encerrada." }
            const workspace = await loadRemoteWorkspace(authSession.user)
            patch({ workspace })
            const order = workspace.orders.find((item) => item.id === orderId)
            return order
              ? { ok: true as const, order }
              : {
                  ok: false as const,
                  error:
                    "O servidor criou o pedido, mas ele não pôde ser carregado.",
                }
          })
          .catch((error) => ({
            ok: false as const,
            error:
              error instanceof Error
                ? error.message
                : "Não foi possível registrar o pedido.",
          }))
      }
      try {
        const products = active.data.products.filter(
          (product) => product.companyId === active.company.id,
        )
        const unitOrders = active.data.orders.filter(
          (order) => order.unitId === active.unit.id,
        )
        const order = buildNewOrder(
          input,
          products,
          active.unit.id,
          unitOrders,
          active.user.name,
          Date.now(),
        )
        commitActive(active.kind, {
          ...active.data,
          orders: [order, ...active.data.orders],
        })
        return { ok: true, order }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof NewOrderError
              ? error.message
              : "Não foi possível registrar o pedido.",
        }
      }
    },
    [commitActive, getActive],
  )

  const openTabAction = useCallback(
    async (
      code: string | null,
      customerName: string | null,
      tableNumber: number | null,
    ): Promise<ActionResult & { tab?: Tab }> => {
      const active = getActive()
      if (!active || !hasPermission(active.membership, "orders:create"))
        return {
          ok: false,
          error: "Você não tem permissão para abrir comandas.",
        }
      try {
        if (!active.isDemo) {
          const id = await openRemoteTab({
            unitId: active.unit.id,
            code,
            customerName,
            tableNumber,
          })
          const authSession = await getAuthSession()
          if (!authSession?.user)
            return { ok: false, error: "Sessão encerrada." }
          const workspace = await loadRemoteWorkspace(authSession.user)
          patch({ workspace })
          const tab = workspace.tabs.find((item) => item.id === id)
          return tab
            ? { ok: true, tab }
            : { ok: false, error: "A comanda criada não pôde ser carregada." }
        }
        const number =
          Math.max(
            0,
            ...active.data.tabs
              .filter((item) => item.unitId === active.unit.id)
              .map((item) => item.number),
          ) + 1
        const cleanCode = (code?.trim() || `C-${number}`).toUpperCase()
        if (
          active.data.tabs.some(
            (item) =>
              item.unitId === active.unit.id &&
              item.status === "open" &&
              item.code.toLowerCase() === cleanCode.toLowerCase(),
          )
        )
          return {
            ok: false,
            error: "Já existe uma comanda aberta com esse código.",
          }
        const tab: Tab = {
          id: crypto.randomUUID(),
          unitId: active.unit.id,
          number,
          code: cleanCode,
          customerName: customerName?.trim() || null,
          tableNumber,
          status: "open",
          openedAt: Date.now(),
          closedAt: null,
          orderIds: [],
          total: 0,
          paid: 0,
          balance: 0,
        }
        commitActive(active.kind, {
          ...active.data,
          tabs: [tab, ...active.data.tabs],
        })
        return { ok: true, tab }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível abrir a comanda.",
        }
      }
    },
    [commitActive, getActive, patch],
  )

  const addOrderToTab = useCallback(
    async (tabId: string, input: NewOrderInput): Promise<ActionResult & {
      order?: Order
    }> => {
      const active = getActive()
      const tab = active?.data.tabs.find(
        (item) =>
          item.id === tabId &&
          item.unitId === active.unit.id &&
          item.status === "open",
      )
      if (!active || !tab)
        return { ok: false, error: "Comanda não encontrada ou já fechada." }
      const result = await createOrderAction(input)
      if (!result.ok || !result.order) return result
      try {
        if (!active.isDemo) await attachRemoteOrderToTab(tabId, result.order.id)
        else {
          const updatedTab = {
            ...tab,
            orderIds: [...tab.orderIds, result.order.id],
            total: tab.total + result.order.total,
            balance: tab.balance + result.order.total,
          }
          commitActive(active.kind, {
            ...active.data,
            tabs: active.data.tabs.map((item) =>
              item.id === tabId ? updatedTab : item,
            ),
            orders: active.data.orders.map((item) =>
              item.id === result.order?.id ? { ...item, tabId } : item,
            ),
          })
        }
        if (!active.isDemo) {
          const authSession = await getAuthSession()
          if (authSession?.user)
            patch({ workspace: await loadRemoteWorkspace(authSession.user) })
        }
        return result
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "O pedido foi criado, mas não pôde ser associado à comanda.",
        }
      }
    },
    [commitActive, createOrderAction, getActive, patch],
  )

  const payTab = useCallback(
    async (
      tabId: string,
      method: PaymentMethod,
      amount: number,
      received: number,
    ): Promise<ActionResult> => {
      const active = getActive()
      const tab = active?.data.tabs.find(
        (item) => item.id === tabId && item.unitId === active.unit.id,
      )
      if (!active || !tab)
        return { ok: false, error: "Comanda não encontrada." }
      try {
        if (!active.isDemo)
          await recordRemoteTabPayment(tabId, method, amount, received)
        else if (
          amount <= 0 ||
          amount > tab.balance ||
          (method === "dinheiro" && received < amount)
        )
          return { ok: false, error: "Valor de pagamento inválido." }
        if (active.isDemo) {
          const next = {
            ...tab,
            paid: tab.paid + amount,
            balance: tab.balance - amount,
          }
          commitActive(active.kind, {
            ...active.data,
            tabs: active.data.tabs.map((item) =>
              item.id === tabId ? next : item,
            ),
          })
        } else {
          const authSession = await getAuthSession()
          if (authSession?.user)
            patch({ workspace: await loadRemoteWorkspace(authSession.user) })
        }
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível registrar o pagamento.",
        }
      }
    },
    [commitActive, getActive, patch],
  )

  const closeTabAction = useCallback(
    async (tabId: string): Promise<ActionResult> => {
      const active = getActive()
      const tab = active?.data.tabs.find(
        (item) => item.id === tabId && item.unitId === active.unit.id,
      )
      if (!active || !tab)
        return { ok: false, error: "Comanda não encontrada." }
      try {
        if (!active.isDemo) await closeRemoteTab(tabId)
        else if (tab.balance > 0)
          return { ok: false, error: "A comanda ainda possui saldo pendente." }
        if (active.isDemo)
          commitActive(active.kind, {
            ...active.data,
            tabs: active.data.tabs.map((item) =>
              item.id === tabId
                ? { ...item, status: "closed", closedAt: Date.now() }
                : item,
            ),
          })
        else {
          const authSession = await getAuthSession()
          if (authSession?.user)
            patch({ workspace: await loadRemoteWorkspace(authSession.user) })
        }
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível fechar a comanda.",
        }
      }
    },
    [commitActive, getActive, patch],
  )

  const recordPaymentRefund = useCallback(
    async (
      orderId: string,
      amount: number,
      reason: string,
    ): Promise<ActionResult> => {
      const active = getActive()
      if (!active || !hasPermission(active.membership, "payments:record"))
        return {
          ok: false,
          error: "Você não tem permissão para registrar estornos.",
        }
      const order = active.data.orders.find(
        (item) => item.id === orderId && item.unitId === active.unit.id,
      )
      const payment = order?.payments?.find(
        (item) => item.amount > item.refunded,
      )
      if (
        !order ||
        !payment ||
        !Number.isInteger(amount) ||
        amount <= 0 ||
        amount > payment.amount - payment.refunded ||
        !reason.trim()
      )
        return {
          ok: false,
          error: "Informe um valor válido e um motivo para o estorno.",
        }
      try {
        if (!active.isDemo) {
          await recordRemotePaymentRefund(payment.id, amount, reason.trim())
          const authSession = await getAuthSession()
          if (authSession?.user)
            patch({ workspace: await loadRemoteWorkspace(authSession.user) })
        } else {
          return {
            ok: false,
            error: "Estornos só estão disponíveis para pagamentos reais.",
          }
        }
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível registrar o estorno.",
        }
      }
    },
    [getActive, patch],
  )

  const manageMember = useCallback(
    async (
      memberId: string,
      role: "owner" | "manager" | "attendant",
      status: "active" | "suspended",
      title: string,
    ): Promise<ActionResult> => {
      const active = getActive()
      if (!active || !hasPermission(active.membership, "team:manage"))
        return {
          ok: false,
          error: "Você não tem permissão para administrar a equipe.",
        }
      if (active.isDemo)
        return {
          ok: false,
          error: "A equipe da demonstração não pode ser alterada.",
        }
      try {
        await manageRemoteCompanyMember(memberId, role, status, title)
        const authSession = await getAuthSession()
        if (authSession?.user)
          patch({ workspace: await loadRemoteWorkspace(authSession.user) })
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível atualizar o membro.",
        }
      }
    },
    [getActive, patch],
  )

  const refreshRemote = useCallback(async () => {
    const authSession = await getAuthSession()
    if (authSession?.user)
      patch({ workspace: await loadRemoteWorkspace(authSession.user) })
  }, [patch])

  const openCashSessionAction = useCallback(
    async (openingAmount: number): Promise<ActionResult> => {
      const active = getActive()
      if (!active || !hasPermission(active.membership, "cash:manage"))
        return {
          ok: false,
          error: "Você não tem permissão para operar o caixa.",
        }
      if (active.isDemo)
        return {
          ok: false,
          error: "O caixa só está disponível para dados reais.",
        }
      try {
        await openRemoteCashSession(active.unit.id, Math.round(openingAmount))
        await refreshRemote()
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível abrir o caixa.",
        }
      }
    },
    [getActive, refreshRemote],
  )

  const recordCashMovementAction = useCallback(
    async (
      sessionId: string,
      type: string,
      amount: number,
      description: string,
    ): Promise<ActionResult> => {
      const active = getActive()
      if (
        !active ||
        active.isDemo ||
        !hasPermission(active.membership, "cash:manage")
      )
        return {
          ok: false,
          error: "Você não tem permissão para movimentar o caixa.",
        }
      try {
        await recordRemoteCashMovement(
          sessionId,
          type,
          Math.round(amount),
          description,
        )
        await refreshRemote()
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível registrar a movimentação.",
        }
      }
    },
    [getActive, refreshRemote],
  )

  const closeCashSessionAction = useCallback(
    async (sessionId: string, amount: number): Promise<ActionResult> => {
      const active = getActive()
      if (
        !active ||
        active.isDemo ||
        !hasPermission(active.membership, "cash:manage")
      )
        return {
          ok: false,
          error: "Você não tem permissão para fechar o caixa.",
        }
      try {
        await closeRemoteCashSession(sessionId, Math.round(amount))
        await refreshRemote()
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível fechar o caixa.",
        }
      }
    },
    [getActive, refreshRemote],
  )

  const adjustInventoryAction = useCallback(
    async (
      productId: string,
      quantityDelta: number,
      movementType: string,
      reason: string,
    ): Promise<ActionResult> => {
      const active = getActive()
      if (
        !active ||
        active.isDemo ||
        !hasPermission(active.membership, "inventory:manage")
      )
        return {
          ok: false,
          error: "Você não tem permissão para ajustar o estoque.",
        }
      try {
        await adjustRemoteInventory(
          active.unit.id,
          productId,
          quantityDelta,
          movementType,
          reason,
        )
        await refreshRemote()
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível ajustar o estoque.",
        }
      }
    },
    [getActive, refreshRemote],
  )

  const saveProduct = useCallback(
    (input: ProductInput, productId: string | null): ActionResult & {
      product?: Product
    } | Promise<ActionResult & { product?: Product }> => {
      const active = getActive()
      if (!active) return { ok: false, error: "Sessão encerrada." }
      if (!hasPermission(active.membership, "products:edit"))
        return { ok: false, error: "Seu perfil não pode editar produtos." }
      const now = Date.now()
      const { categoryId, categories } = resolveCategory(
        input.categoryName,
        active.company.id,
        active.data.categories,
      )
      const companyProducts = active.data.products.filter(
        (item) => item.companyId === active.company.id,
      )
      if (!active.isDemo) {
        const existingCategory = active.data.categories.find(
          (category) =>
            category.companyId === active.company.id &&
            category.name.toLowerCase() ===
              input.categoryName.trim().toLowerCase(),
        )
        const sku = productId
          ? (companyProducts.find((product) => product.id === productId)?.sku ??
            `PRD-${crypto.randomUUID().slice(0, 8)}`)
          : `PRD-${crypto.randomUUID().slice(0, 8)}`
        return saveRemoteProduct(
          active.company.id,
          input,
          productId,
          existingCategory?.id ?? null,
          sku,
        )
          .then(async (savedId) => {
            const authSession = await getAuthSession()
            if (!authSession?.user)
              return { ok: false as const, error: "Sessão encerrada." }
            const workspace = await loadRemoteWorkspace(authSession.user)
            patch({ workspace })
            const product = workspace.products.find(
              (item) => item.id === savedId,
            )
            return product
              ? { ok: true as const, product }
              : {
                  ok: false as const,
                  error: "O produto salvo não pôde ser carregado.",
                }
          })
          .catch((error) => ({
            ok: false as const,
            error:
              error instanceof Error
                ? error.message
                : "Não foi possível salvar o produto.",
          }))
      }
      let product: Product
      let products: Product[]
      if (productId) {
        const before = companyProducts.find((item) => item.id === productId)
        if (!before) return { ok: false, error: "Produto não encontrado." }
        product = updateProduct(before, input, categoryId, now)
        products = active.data.products.map((item) =>
          item.id === productId ? product : item,
        )
      } else {
        product = createProduct(
          input,
          active.company.id,
          categoryId,
          categories,
          companyProducts,
          now,
        )
        products = [...active.data.products, product]
      }
      commitActive(active.kind, { ...active.data, categories, products })
      return { ok: true, product }
    },
    [commitActive, getActive],
  )

  const setProductActive = useCallback(
    (
      productId: string,
      isActive: boolean,
    ): ActionResult | Promise<ActionResult> => {
      const active = getActive()
      if (!active) return { ok: false, error: "Sessão encerrada." }
      if (!hasPermission(active.membership, "products:edit"))
        return { ok: false, error: "Seu perfil não pode alterar produtos." }
      const target = active.data.products.find(
        (item) => item.id === productId && item.companyId === active.company.id,
      )
      if (!target) return { ok: false, error: "Produto não encontrado." }
      if (!active.isDemo) {
        return setRemoteProductActive(productId, isActive)
          .then(async () => {
            const authSession = await getAuthSession()
            if (authSession?.user)
              patch({ workspace: await loadRemoteWorkspace(authSession.user) })
            return { ok: true as const }
          })
          .catch((error) => ({
            ok: false as const,
            error:
              error instanceof Error
                ? error.message
                : "Não foi possível alterar o produto.",
          }))
      }
      const updated = { ...target, active: isActive, updatedAt: Date.now() }
      commitActive(active.kind, {
        ...active.data,
        products: active.data.products.map((item) =>
          item.id === productId ? updated : item,
        ),
      })
      return { ok: true }
    },
    [commitActive, getActive],
  )

  const updateCompanyName = useCallback(
    (name: string): ActionResult => {
      const active = getActive()
      if (!active) return { ok: false, error: "Sessão encerrada." }
      if (!hasPermission(active.membership, "settings:manage"))
        return {
          ok: false,
          error: "Somente a pessoa responsável pode alterar a empresa.",
        }
      const error = validateCompanyName(name)
      if (error) return { ok: false, error }
      commitActive(active.kind, {
        ...active.data,
        companies: active.data.companies.map((item) =>
          item.id === active.company.id ? { ...item, name: name.trim() } : item,
        ),
      })
      return { ok: true }
    },
    [commitActive, getActive],
  )

  const saveUnit = useCallback(
    (values: UnitFormValues, unitId: string | null): ActionResult => {
      const active = getActive()
      if (!active) return { ok: false, error: "Sessão encerrada." }
      if (!hasPermission(active.membership, "settings:manage"))
        return {
          ok: false,
          error: "Somente a pessoa responsável pode alterar unidades.",
        }
      if (unitId) {
        const units = active.data.units.map((item) =>
          item.id === unitId && item.companyId === active.company.id
            ? {
                ...item,
                name: values.name.trim(),
                address: values.address.trim(),
              }
            : item,
        )
        commitActive(active.kind, { ...active.data, units })
      } else {
        commitActive(
          active.kind,
          addUnit(active.data, active.company.id, values).data,
        )
      }
      return { ok: true }
    },
    [commitActive, getActive],
  )

  const updateUnitFeaturesAction = useCallback(
    async (
      unitId: string,
      usesTabs: boolean,
      usesTables: boolean,
    ): Promise<ActionResult> => {
      const active = getActive()
      if (!active || !hasPermission(active.membership, "settings:manage"))
        return {
          ok: false,
          error:
            "Você não tem permissão para alterar as configurações da unidade.",
        }
      const target = active.data.units.find(
        (item) => item.id === unitId && item.companyId === active.company.id,
      )
      if (!target) return { ok: false, error: "Unidade não encontrada." }
      try {
        if (!active.isDemo) {
          await updateRemoteUnitFeatures(unitId, usesTabs, usesTables)
          const authSession = await getAuthSession()
          if (authSession?.user)
            patch({ workspace: await loadRemoteWorkspace(authSession.user) })
        } else {
          commitActive(active.kind, {
            ...active.data,
            units: active.data.units.map((item) =>
              item.id === unitId ? { ...item, usesTabs, usesTables } : item,
            ),
          })
        }
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Não foi possível salvar as configurações da unidade.",
        }
      }
    },
    [commitActive, getActive, patch],
  )

  const resetDemo = useCallback((): ActionResult => {
    // Só a demonstração é substituída. Os dados da empresa do usuário não são tocados.
    const { session } = stateRef.current
    if (session?.kind !== "demo")
      return {
        ok: false,
        error: "A restauração só está disponível no modo demonstração.",
      }
    const demo = createDemoData(Date.now())
    const next =
      demo.currentUserId && demo.companies[0]
        ? createSession(
            demo,
            demo.currentUserId,
            demo.companies[0].id,
            session.unitId,
            Date.now(),
          )
        : null
    patch({ demo, session: next })
    return { ok: true }
  }, [patch])

  const exportActiveData = useCallback(() => {
    const active = getActive()
    if (!active) return
    const date = new Date().toISOString().slice(0, 10)
    downloadText(
      `mesaflow-${active.isDemo ? "demonstracao" : "empresa"}-${date}.json`,
      JSON.stringify(active.data, null, 2),
    )
  }, [getActive])

  const downloadStoredWorkspace = useCallback(() => {
    const raw = readText(STORAGE_KEYS.workspace)
    if (raw !== null)
      downloadText(
        `mesaflow-dados-salvos-${new Date().toISOString().slice(0, 10)}.json`,
        raw,
      )
  }, [])

  const downloadLegacyData = useCallback(() => {
    const raw = readText(STORAGE_KEYS.legacyData)
    if (raw !== null) downloadText("mesaflow-versao-anterior.json", raw)
  }, [])

  const recoverWorkspace = useCallback(() => {
    // Guarda o conteúdo ilegível numa chave de backup antes de começar do zero.
    backupKey(STORAGE_KEYS.workspace, Date.now())
    patch({
      workspace: emptyWorkspace(),
      session: null,
      status: "ready",
      errorMessage: null,
    })
  }, [patch])

  const retryLoad = useCallback(() => {
    window.location.reload()
  }, [])

  const active = useMemo(() => resolveActive(state), [state])
  const can = useCallback(
    (permission: Permission) =>
      hasPermission(active?.membership ?? null, permission),
    [active],
  )

  const value = useMemo<StoreValue>(
    () => ({
      status: state.status,
      errorMessage: state.errorMessage,
      storageAvailable: state.storageAvailable,
      legacyPresent: state.legacyPresent,
      demoUnreadable: state.demoUnreadable,
      errorKind: state.errorKind,
      supabaseConfigured: isSupabaseAuthAvailable(),
      workspace: state.workspace,
      session: state.session,
      authenticated: state.authenticated,
      active,
      can,
      createLocalUser: createLocalUserAction,
      createCompany: createCompanyAction,
      createRemoteCompany: createRemoteCompanyAction,
      enterCompany,
      startDemo,
      signOut,
      switchUnit,
      changeOrderStatus,
      createOrder: createOrderAction,
      openTab: openTabAction,
      addOrderToTab,
      payTab,
      closeTab: closeTabAction,
      recordPaymentRefund,
      manageMember,
      saveProduct,
      setProductActive,
      updateCompanyName,
      saveUnit,
      updateUnitFeatures: updateUnitFeaturesAction,
      openCashSession: openCashSessionAction,
      recordCashMovement: recordCashMovementAction,
      closeCashSession: closeCashSessionAction,
      adjustInventory: adjustInventoryAction,
      resetDemo,
      exportActiveData,
      downloadStoredWorkspace,
      downloadLegacyData,
      recoverWorkspace,
      retryLoad,
    }),
    [
      state.status,
      state.errorMessage,
      state.storageAvailable,
      state.legacyPresent,
      state.demoUnreadable,
      state.errorKind,
      state.workspace,
      state.session,
      state.authenticated,
      active,
      can,
      createLocalUserAction,
      createCompanyAction,
      createRemoteCompanyAction,
      enterCompany,
      startDemo,
      signOut,
      switchUnit,
      changeOrderStatus,
      createOrderAction,
      openTabAction,
      addOrderToTab,
      payTab,
      closeTabAction,
      recordPaymentRefund,
      manageMember,
      saveProduct,
      setProductActive,
      updateCompanyName,
      saveUnit,
      updateUnitFeaturesAction,
      openCashSessionAction,
      recordCashMovementAction,
      closeCashSessionAction,
      adjustInventoryAction,
      resetDemo,
      exportActiveData,
      downloadStoredWorkspace,
      downloadLegacyData,
      recoverWorkspace,
      retryLoad,
    ],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useAppStore(): StoreValue {
  const context = useContext(StoreContext)
  if (!context)
    throw new Error("useAppStore deve ser usado dentro de AppStoreProvider.")
  return context
}

/** Para telas internas: garante uma sessão ativa com empresa, unidade e vínculo válidos. */
export function useWorkspace() {
  const store = useAppStore()
  if (!store.active) throw new Error("useWorkspace requer uma sessão ativa.")
  return { ...store, ...store.active }
}
