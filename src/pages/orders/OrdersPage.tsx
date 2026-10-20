import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Inbox, Plus, SearchX } from 'lucide-react'
import type { Order } from '@/types'
import { cn } from '@/lib/cn'
import { formatCurrency, formatDuration, formatShortDate, formatTime } from '@/lib/format'
import { STATUS_LABELS } from '@/lib/labels'
import { startOfDay } from '@/lib/date'
import { useNow } from '@/lib/hooks'
import { navigate, useRoute } from '@/lib/router'
import { NEXT_ACTION_LABELS, ORDER_PERIOD_OPTIONS, ORDER_VIEWS, countByView, describeOrderTarget, filterOrders, getNextStatus, isActiveStatus, summarizeItems, type OrderFilters, type OrderPeriod } from '@/services/orders'
import { useWorkspace } from '@/services/store'
import { Button } from '@/components/ui/Button'
import { Card, PageHeader } from '@/components/ui/Card'
import { ChannelLabel, EmptyState, StatusBadge } from '@/components/ui/Feedback'
import { SearchInput, Select } from '@/components/ui/Form'
import { Pagination, Table, Td, Th } from '@/components/ui/Table'
import { useToast } from '@/components/ui/Toast'
import { NewOrderModal } from './NewOrderModal'
import { OrderDetailsDrawer } from './OrderDetailsDrawer'

const PAGE_SIZE = 20
const DEFAULT_FILTERS: OrderFilters = { search: '', view: 'andamento', period: 'hoje' }

function OrderTime({ order, now }: { order: Order; now: number }) {
  const late = order.status === 'novo' && now - order.createdAt > 10 * 60_000
  return (
    <span className="block">
      <span className="block text-stone-800 tabular-nums">
        {order.createdAt < startOfDay(now) ? `${formatShortDate(order.createdAt)} ` : ''}
        {formatTime(order.createdAt)}
      </span>
      {isActiveStatus(order.status) ? <span className={cn('block text-xs tabular-nums', late ? 'font-medium text-amber-700' : 'text-stone-500')}>há {formatDuration(order.createdAt, now)}</span> : null}
    </span>
  )
}

export function OrdersPage() {
  const { data, unit, company, can, changeOrderStatus } = useWorkspace()
  const { notify } = useToast()
  const route = useRoute()
  const now = useNow(30_000)
  const [filters, setFilters] = useState<OrderFilters>(DEFAULT_FILTERS)
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [newOrderOpen, setNewOrderOpen] = useState(false)

  // Parâmetros vindos de outras telas (notificações, Início).
  useEffect(() => {
    const orderId = route.params.get('pedido')
    const openNew = route.params.get('novo') === '1'
    if (!orderId && !openNew && !route.params.get('status')) return
    if (orderId) setSelectedId(orderId)
    if (openNew) setNewOrderOpen(true)
    navigate('/pedidos', { replace: true })
  }, [route.params])

  const unitOrders = useMemo(() => data.orders.filter((order) => order.unitId === unit.id), [data.orders, unit.id])
  const counts = useMemo(() => countByView(unitOrders, filters, now), [unitOrders, filters, now])
  const filtered = useMemo(() => filterOrders(unitOrders, filters, now).sort((a, b) => (filters.view === 'andamento' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt)), [unitOrders, filters, now])
  const hasProducts = data.products.some((product) => product.companyId === company.id)

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selected = selectedId ? unitOrders.find((order) => order.id === selectedId) ?? null : null

  useEffect(() => setPage(1), [filters, unit.id])
  const previousUnit = useRef(unit.id)
  useEffect(() => {
    if (previousUnit.current !== unit.id) setSelectedId(null)
    previousUnit.current = unit.id
  }, [unit.id])

  const advance = async (order: Order) => {
    const next = getNextStatus(order.status)
    if (!next) return
    const result = await changeOrderStatus(order.id, next)
    notify(result.ok ? { title: `Pedido #${order.number}: ${STATUS_LABELS[next].toLowerCase()}` } : { title: 'Não foi possível atualizar o pedido', description: result.error, tone: 'error' })
  }

  const quickAction = (order: Order, fullWidth = false) => {
    const label = NEXT_ACTION_LABELS[order.status]
    if (!label || !can('orders:update')) return null
    return (
      <Button size="sm" variant={order.status === 'novo' ? 'primary' : 'secondary'} className={fullWidth ? 'w-full' : 'w-40'} onClick={(event) => { event.stopPropagation(); advance(order) }}>
        {label}
      </Button>
    )
  }

  const searching = filters.search.trim() !== ''

  return (
    <div className="animate-rise-in">
      <PageHeader
        title="Pedidos"
        description={`Unidade ${unit.name}`}
        actions={can('orders:create') && hasProducts ? <Button variant="primary" icon={Plus} onClick={() => setNewOrderOpen(true)}>Novo pedido</Button> : null}
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-stone-100 p-4 sm:p-5">
          <div role="tablist" aria-label="Situação dos pedidos" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5">
            {ORDER_VIEWS.map((view) => {
              const selectedTab = filters.view === view.value
              return (
                <button
                  key={view.value}
                  type="button"
                  role="tab"
                  aria-selected={selectedTab}
                  onClick={() => setFilters({ ...filters, view: view.value })}
                  className={cn('flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors', selectedTab ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900')}
                >
                  {view.label}
                  <span className={cn('rounded px-1 text-[11px] tabular-nums', selectedTab ? 'bg-white/15 text-white' : 'bg-stone-100 text-stone-500')}>{counts[view.value]}</span>
                </button>
              )
            })}
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <SearchInput label="Buscar pedidos" value={filters.search} onChange={(search) => setFilters({ ...filters, search })} placeholder="Número, cliente ou mesa" className="sm:max-w-sm sm:flex-1" />
            {filters.view !== 'andamento' ? (
              <Select aria-label="Período" value={filters.period} onChange={(event) => setFilters({ ...filters, period: event.target.value as OrderPeriod })} className="sm:w-48">
                {ORDER_PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            ) : null}
          </div>
        </div>

        {filtered.length === 0 ? (
          searching ? (
            <EmptyState icon={SearchX} title="Nenhum pedido encontrado" description="Confira o número ou o nome digitado." action={<Button onClick={() => setFilters({ ...filters, search: '' })}>Limpar busca</Button>} />
          ) : unitOrders.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="Nenhum pedido registrado ainda"
              description={hasProducts ? 'Registre o primeiro pedido para começar.' : 'Adicione seus produtos antes de registrar pedidos.'}
              action={hasProducts ? (can('orders:create') ? <Button variant="primary" icon={Plus} onClick={() => setNewOrderOpen(true)}>Novo pedido</Button> : undefined) : can('products:edit') ? <Button variant="primary" icon={Plus} onClick={() => navigate('/produtos?novo=1')}>Adicionar produto</Button> : undefined}
            />
          ) : (
            <EmptyState icon={Inbox} title={filters.view === 'andamento' ? 'Nenhum pedido em andamento' : 'Nenhum pedido neste período'} description={filters.view === 'andamento' ? 'Tudo em dia por aqui.' : 'Escolha outro período para ver mais pedidos.'} />
          )
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Pedido</Th>
                    <Th>Cliente / mesa</Th>
                    <Th className="hidden lg:table-cell">Itens</Th>
                    <Th>Horário</Th>
                    <Th align="right">Total</Th>
                    <Th>Situação</Th>
                    <Th align="right"><span className="sr-only">Ações</span></Th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((order) => (
                    <tr key={order.id} onClick={() => setSelectedId(order.id)} className="group/row cursor-pointer transition-colors hover:bg-stone-50/80">
                      <Td>
                        <button type="button" onClick={(event) => { event.stopPropagation(); setSelectedId(order.id) }} className="font-semibold text-stone-900 tabular-nums hover:text-brand-700 focus-visible:underline focus-visible:outline-none">
                          #{order.number}
                        </button>
                      </Td>
                      <Td>
                        <span className="block max-w-[200px] truncate text-stone-800">{describeOrderTarget(order)}</span>
                        <ChannelLabel channel={order.channel} tableNumber={order.tableNumber} className="text-xs" />
                      </Td>
                      <Td className="hidden max-w-[280px] lg:table-cell"><span className="block truncate text-[13px] text-stone-600">{summarizeItems(order)}</span></Td>
                      <Td><OrderTime order={order} now={now} /></Td>
                      <Td align="right" className={cn('font-medium tabular-nums', order.status === 'cancelado' ? 'text-stone-400 line-through' : 'text-stone-900')}>{formatCurrency(order.total)}</Td>
                      <Td><StatusBadge status={order.status} /></Td>
                      <Td align="right" className="w-px whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {quickAction(order)}
                          <ChevronRight size={16} className="text-stone-300 group-hover/row:text-stone-500" aria-hidden />
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            <ul className="divide-y divide-stone-100 md:hidden">
              {visible.map((order) => (
                <li key={order.id}>
                  <div role="button" tabIndex={0} onClick={() => setSelectedId(order.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedId(order.id) } }} className="block px-4 py-3.5 active:bg-stone-50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-stone-900 tabular-nums">#{order.number}</span>
                        <ChannelLabel channel={order.channel} tableNumber={order.tableNumber} className="text-xs" />
                      </span>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="mt-1.5 truncate text-sm text-stone-800">{describeOrderTarget(order)}</p>
                    <p className="truncate text-xs text-stone-500">{summarizeItems(order)}</p>
                    <div className="mt-2 flex items-end justify-between gap-3 text-sm">
                      <span className="text-xs"><OrderTime order={order} now={now} /></span>
                      <span className={cn('font-semibold tabular-nums', order.status === 'cancelado' ? 'text-stone-400 line-through' : 'text-stone-900')}>{formatCurrency(order.total)}</span>
                    </div>
                    {quickAction(order, true) ? <div className="mt-3">{quickAction(order, true)}</div> : null}
                  </div>
                </li>
              ))}
            </ul>

            {filtered.length > PAGE_SIZE ? <Pagination page={currentPage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} itemLabel="pedidos" /> : null}
          </>
        )}
      </Card>

      <NewOrderModal open={newOrderOpen} onClose={() => setNewOrderOpen(false)} onCreated={() => setFilters(DEFAULT_FILTERS)} />
      <OrderDetailsDrawer order={selected} onClose={() => setSelectedId(null)} />
    </div>
  )
}
