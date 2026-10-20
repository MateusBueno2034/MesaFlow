import { useState } from "react"
import {
  Ban,
  Check,
  CircleX,
  Clock,
  CreditCard,
  MapPin,
  User,
} from "lucide-react"
import type { Order } from "@/types"
import { cn } from "@/lib/cn"
import {
  formatCurrency,
  formatDateTime,
  formatDuration,
  formatRelativeTime,
  formatTime,
} from "@/lib/format"
import { PAYMENT_LABELS, STATUS_LABELS } from "@/lib/labels"
import { useNow } from "@/lib/hooks"
import {
  NEXT_ACTION_LABELS,
  STATUS_FLOW,
  getNextStatus,
  isActiveStatus,
} from "@/services/orders"
import { useWorkspace } from "@/services/store"
import { Button } from "@/components/ui/Button"
import { Input, Textarea } from "@/components/ui/Form"
import { ChannelLabel, StatusBadge } from "@/components/ui/Feedback"
import { ConfirmDialog, Drawer } from "@/components/ui/Overlay"
import { useToast } from "@/components/ui/Toast"

function StatusProgress({ order }: { order: Order }) {
  if (order.status === "cancelado") {
    const cancelledAt = order.history.find(
      (event) => event.status === "cancelado",
    )
    return (
      <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[13px] text-rose-800">
        <CircleX
          size={16}
          className="mt-px shrink-0 text-rose-600"
          aria-hidden
        />
        <span>
          Pedido cancelado
          {cancelledAt
            ? ` às ${formatTime(cancelledAt.at)} por ${cancelledAt.actor}`
            : ""}
          . O valor não entra no faturamento.
        </span>
      </div>
    )
  }
  const currentIndex = STATUS_FLOW.indexOf(order.status)
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Etapas do pedido">
      {STATUS_FLOW.map((status, index) => {
        const done = index <= currentIndex
        const event = order.history.find((item) => item.status === status)
        return (
          <li
            key={status}
            aria-current={index === currentIndex ? "step" : undefined}
          >
            <div
              className={cn(
                "h-1.5 rounded-full",
                done
                  ? index === currentIndex && status !== "entregue"
                    ? "bg-brand-500"
                    : "bg-brand-600"
                  : "bg-stone-200",
              )}
            />
            <p
              className={cn(
                "mt-1.5 text-xs",
                done ? "font-medium text-stone-800" : "text-stone-400",
              )}
            >
              {STATUS_LABELS[status]}
            </p>
            <p className="text-[11px] text-stone-400 tabular-nums">
              {event ? formatTime(event.at) : "—"}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

export function OrderDetailsDrawer({
  order,
  onClose,
}: {
  order: Order | null
  onClose: () => void
}) {
  const { can, changeOrderStatus, recordPaymentRefund, unit } = useWorkspace()
  const { notify } = useToast()
  const now = useNow(30_000)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [refundAmount, setRefundAmount] = useState("")
  const [refundReason, setRefundReason] = useState("")

  if (!order)
    return (
      <Drawer
        open={false}
        onClose={onClose}
        title=""
        label="Detalhes do pedido"
      >
        {null}
      </Drawer>
    )

  const next = getNextStatus(order.status)
  const nextLabel = NEXT_ACTION_LABELS[order.status]
  const active = isActiveStatus(order.status)

  const apply = async (status: Order["status"]) => {
    const result = await changeOrderStatus(order.id, status)
    notify(
      result.ok
        ? {
            title: `Pedido #${order.number}: ${STATUS_LABELS[status].toLowerCase()}`,
            tone: status === "cancelado" ? "info" : "success",
          }
        : {
            title: "Não foi possível atualizar o pedido",
            description: result.error,
            tone: "error",
          },
    )
  }

  const details = [
    {
      icon: MapPin,
      label: "Modalidade",
      value: (
        <ChannelLabel
          channel={order.channel}
          tableNumber={order.tableNumber}
          className="text-sm text-stone-800"
        />
      ),
    },
    {
      icon: User,
      label: "Cliente",
      value: order.customerName ?? "Não informado",
    },
    {
      icon: CreditCard,
      label: "Pagamento",
      value: order.payment ? PAYMENT_LABELS[order.payment] : "Não informado",
    },
    {
      icon: Clock,
      label: active ? "Tempo em aberto" : "Duração total",
      value: formatDuration(order.createdAt, active ? now : order.updatedAt),
    },
  ]

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        label={`Detalhes do pedido ${order.number}`}
        title={
          <span className="flex items-center gap-2.5">
            Pedido #{order.number}
            <StatusBadge status={order.status} />
          </span>
        }
        subtitle={`${formatDateTime(order.createdAt)} · ${formatRelativeTime(order.createdAt, now)} · ${unit.name}`}
        footer={
          active ? (
            <div className="flex flex-col gap-2 sm:flex-row-reverse sm:items-center">
              {can("orders:update") && next && nextLabel ? (
                <Button
                  variant="primary"
                  icon={Check}
                  className="sm:flex-1"
                  onClick={() => apply(next)}
                >
                  {nextLabel}
                </Button>
              ) : null}
              {can("orders:cancel") ? (
                <Button
                  variant="danger-ghost"
                  icon={Ban}
                  onClick={() => setConfirmCancel(true)}
                >
                  Cancelar pedido
                </Button>
              ) : (
                <p className="text-xs text-stone-500 sm:flex-1">
                  Somente gerentes e responsáveis podem cancelar pedidos.
                </p>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-stone-500">
              Pedido encerrado. Não há ações disponíveis.
            </p>
          )
        }
      >
        <div className="space-y-6 px-5 py-5">
          <StatusProgress order={order} />

          <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
            {details.map(({ icon: Icon, label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="flex items-center gap-1.5 text-xs text-stone-500">
                  <Icon size={13} className="text-stone-400" aria-hidden />
                  {label}
                </dt>
                <dd className="mt-1 truncate text-sm text-stone-800">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <section>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-stone-400">
              Itens
            </h3>
            <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
              {order.items.map((item) => (
                <li
                  key={item.productId}
                  className="flex items-start gap-3 px-3.5 py-2.5 text-sm"
                >
                  <span className="w-7 shrink-0 font-medium text-stone-500 tabular-nums">
                    {item.quantity}×
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-stone-800">{item.name}</span>
                    <span className="block text-xs text-stone-500 tabular-nums">
                      {formatCurrency(item.unitPrice)} cada
                    </span>
                  </span>
                  <span className="font-medium text-stone-900 tabular-nums">
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1.5 px-1 text-sm">
              <div className="flex justify-between text-stone-600">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">
                  {formatCurrency(order.subtotal)}
                </dd>
              </div>
              {order.serviceFee > 0 ? (
                <div className="flex justify-between text-stone-600">
                  <dt>Taxa de serviço (10%)</dt>
                  <dd className="tabular-nums">
                    {formatCurrency(order.serviceFee)}
                  </dd>
                </div>
              ) : null}
              <div
                className={cn(
                  "flex justify-between border-t border-stone-100 pt-2 font-semibold text-stone-900",
                  order.status === "cancelado" && "text-stone-400 line-through",
                )}
              >
                <dt>Total</dt>
                <dd className="tabular-nums">{formatCurrency(order.total)}</dd>
              </div>
            </dl>
          </section>

          {can("payments:record") &&
          (order.paid ?? 0) > 0 &&
          order.payments?.some(
            (payment) => payment.amount > payment.refunded,
          ) ? (
            <section className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
              <h3 className="text-xs font-medium uppercase tracking-wider text-amber-800">
                Registrar estorno administrativo
              </h3>
              <p className="mt-1 text-xs text-amber-700">
                O registro preserva o pagamento original. A devolução bancária
                deve ser feita pelo operador no meio de pagamento
                correspondente.
              </p>
              <div className="mt-3 space-y-2">
                <Input
                  aria-label="Valor do estorno"
                  inputMode="decimal"
                  value={refundAmount}
                  onChange={(event) => setRefundAmount(event.target.value)}
                  placeholder="Valor do estorno"
                />
                <Textarea
                  aria-label="Motivo do estorno"
                  value={refundReason}
                  onChange={(event) => setRefundReason(event.target.value)}
                  placeholder="Motivo obrigatório"
                  rows={2}
                />
                <Button
                  onClick={async () => {
                    const amount = Math.round(
                      Number(refundAmount.replace(",", ".")) * 100,
                    )
                    const result = await recordPaymentRefund(
                      order.id,
                      amount,
                      refundReason,
                    )
                    notify(
                      result.ok
                        ? { title: "Estorno registrado", tone: "success" }
                        : {
                            title: "Não foi possível registrar o estorno",
                            description: result.error,
                            tone: "error",
                          },
                    )
                    if (result.ok) {
                      setRefundAmount("")
                      setRefundReason("")
                    }
                  }}
                >
                  Registrar estorno
                </Button>
              </div>
            </section>
          ) : null}

          <section>
            <h3 className="mb-3 text-xs font-medium uppercase tracking-wider text-stone-400">
              Histórico
            </h3>
            <ol className="space-y-3">
              {[...order.history].reverse().map((event, index) => (
                <li
                  key={`${event.status}-${event.at}`}
                  className="flex gap-3 text-[13px]"
                >
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      index === 0
                        ? "bg-brand-500 ring-4 ring-brand-100"
                        : "bg-stone-300",
                    )}
                    aria-hidden
                  />
                  <span className="flex-1">
                    <span className="font-medium text-stone-800">
                      {STATUS_LABELS[event.status]}
                    </span>
                    <span className="text-stone-500"> · {event.actor}</span>
                  </span>
                  <span className="text-stone-500 tabular-nums">
                    {formatTime(event.at)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={`Cancelar o pedido #${order.number}?`}
        description="O pedido sairá da fila de atendimento e o valor deixará de contar no faturamento. Esta ação não pode ser desfeita."
        confirmLabel="Cancelar pedido"
        onConfirm={() => {
          setConfirmCancel(false)
          apply("cancelado")
        }}
      />
    </>
  )
}
