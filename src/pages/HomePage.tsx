import { useMemo, useState } from 'react'
import { ArrowRight, BellRing, CircleCheck, Inbox, Package, Plus } from 'lucide-react'
import type { Order } from '@/types'
import { cn } from '@/lib/cn'
import { formatCurrency, formatDuration, formatLongDate, formatNumber, pluralize } from '@/lib/format'
import { STATUS_LABELS } from '@/lib/labels'
import { useNow } from '@/lib/hooks'
import { navigate } from '@/lib/router'
import { WAITING_ALERT_MINUTES, computeDaySummary, getActiveOrders } from '@/services/dashboard'
import { NEXT_ACTION_LABELS, describeOrderTarget, getNextStatus } from '@/services/orders'
import { useWorkspace } from '@/services/store'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, PageHeader } from '@/components/ui/Card'
import { ChannelLabel, EmptyState, StatusBadge } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { NewOrderModal } from './orders/NewOrderModal'
import { OrderDetailsDrawer } from './orders/OrderDetailsDrawer'

const LIST_LIMIT = 8

export function HomePage() {
  const { data, unit, company, user, can, changeOrderStatus } = useWorkspace()
  const { notify } = useToast()
  const now = useNow(30_000)
  const [newOrderOpen, setNewOrderOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const unitOrders = useMemo(() => data.orders.filter((order) => order.unitId === unit.id), [data.orders, unit.id])
  const summary = useMemo(() => computeDaySummary(unitOrders, now), [unitOrders, now])
  const active = useMemo(() => getActiveOrders(unitOrders), [unitOrders])
  const hasProducts = data.products.some((product) => product.companyId === company.id)
  const waiting = active.filter((order) => order.status === 'novo')
  const ready = active.filter((order) => order.status === 'pronto')
  const late = waiting.filter((order) => now - order.createdAt > WAITING_ALERT_MINUTES * 60_000)
  const selected = selectedId ? unitOrders.find((order) => order.id === selectedId) ?? null : null

  const advance = async (order: Order) => {
    const next = getNextStatus(order.status)
    if (!next) return
    const result = await changeOrderStatus(order.id, next)
    notify(result.ok ? { title: `Pedido #${order.number}: ${STATUS_LABELS[next].toLowerCase()}` } : { title: 'Não foi possível atualizar', description: result.error, tone: 'error' })
  }

  const attention: string[] = []
  if (waiting.length) attention.push(`${pluralize(waiting.length, 'pedido novo aguardando', 'pedidos novos aguardando')} preparo${late.length ? ` (${late.length} há mais de ${WAITING_ALERT_MINUTES} min)` : ''}`)
  if (ready.length) attention.push(`${pluralize(ready.length, 'pedido pronto', 'pedidos prontos')} para entregar`)

  return (
    <div className="animate-rise-in">
      <PageHeader
        title={`Olá, ${user.name.split(' ')[0]}`}
        description={`${formatLongDate(now)} · ${unit.name}`}
        actions={can('orders:create') && hasProducts ? <Button variant="primary" icon={Plus} onClick={() => setNewOrderOpen(true)}>Novo pedido</Button> : null}
      />

      {!hasProducts ? (
        <Card className="mb-4">
          <EmptyState
            icon={Package}
            title="Comece adicionando seus produtos"
            description="Com os produtos cadastrados, você já pode registrar pedidos."
            action={can('products:edit') ? <Button variant="primary" icon={Plus} onClick={() => navigate('/produtos?novo=1')}>Adicionar produto</Button> : undefined}
          />
        </Card>
      ) : null}

      {attention.length ? (
        <div role="status" className={cn('mb-4 flex items-start gap-3 rounded-xl border px-4 py-3', late.length ? 'border-amber-200 bg-amber-50' : 'border-sky-200 bg-sky-50')}>
          <BellRing size={18} className={cn('mt-0.5 shrink-0', late.length ? 'text-amber-600' : 'text-sky-600')} aria-hidden />
          <div className="text-sm">
            <p className="font-semibold text-stone-900">Precisa de atenção</p>
            <p className="text-stone-700">{attention.join(' · ')}</p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Pedidos em andamento"
            description={active.length ? `${pluralize(active.length, 'pedido', 'pedidos')}, do mais antigo para o mais recente` : undefined}
            action={active.length > 0 ? <Button size="sm" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('/pedidos')}>Ver todos</Button> : null}
          />
          {active.length === 0 ? (
            <EmptyState compact icon={hasProducts ? CircleCheck : Inbox} title="Nenhum pedido em andamento" description={hasProducts ? 'Quando um pedido for registrado, ele aparece aqui até ser concluído.' : undefined} />
          ) : (
            <ul className="border-t border-stone-100">
              {active.slice(0, LIST_LIMIT).map((order) => {
                const label = NEXT_ACTION_LABELS[order.status]
                const isLate = order.status === 'novo' && now - order.createdAt > WAITING_ALERT_MINUTES * 60_000
                return (
                  <li key={order.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-stone-100 px-5 py-3 last:border-b-0 sm:flex-nowrap">
                    <button type="button" onClick={() => setSelectedId(order.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <span className="w-14 shrink-0">
                        <span className="block text-sm font-semibold text-stone-900 tabular-nums">#{order.number}</span>
                        <span className={cn('block text-xs tabular-nums', isLate ? 'font-medium text-amber-700' : 'text-stone-500')}>{formatDuration(order.createdAt, now)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-stone-800">{describeOrderTarget(order)}</span>
                        <ChannelLabel channel={order.channel} tableNumber={order.tableNumber} className="text-xs" />
                      </span>
                      <StatusBadge status={order.status} />
                    </button>
                    {label && can('orders:update') ? (
                      <Button size="sm" variant={order.status === 'novo' ? 'primary' : 'secondary'} className="w-full sm:w-40" onClick={() => advance(order)}>{label}</Button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
          {active.length > LIST_LIMIT ? <p className="border-t border-stone-100 px-5 py-2.5 text-[13px] text-stone-500">E mais {active.length - LIST_LIMIT} em Pedidos.</p> : null}
        </Card>

        <Card>
          <CardHeader title="Resumo de hoje" description="Sem pedidos cancelados" />
          <dl className="divide-y divide-stone-100 border-t border-stone-100">
            {[
              { label: 'Vendas', value: formatCurrency(summary.revenue) },
              { label: 'Pedidos', value: formatNumber(summary.orderCount) },
              { label: 'Ticket médio', value: formatCurrency(summary.averageTicket) },
            ].map((item) => (
              <div key={item.label} className="flex items-baseline justify-between gap-3 px-5 py-3.5">
                <dt className="text-sm text-stone-500">{item.label}</dt>
                <dd className="text-lg font-semibold text-stone-900 tabular-nums">{item.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <NewOrderModal open={newOrderOpen} onClose={() => setNewOrderOpen(false)} />
      <OrderDetailsDrawer order={selected} onClose={() => setSelectedId(null)} />
    </div>
  )
}
