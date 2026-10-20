import { useMemo, useState } from "react"

import { Check, Plus, ReceiptText } from "lucide-react"

import type { PaymentMethod, Tab } from "@/types"

import { formatCurrency } from "@/lib/format"

import { PAYMENT_LABELS } from "@/lib/labels"

import { useWorkspace } from "@/services/store"

import { Button } from "@/components/ui/Button"

import { Card, PageHeader } from "@/components/ui/Card"

import { EmptyState } from "@/components/ui/Feedback"

import { Field, Input, Select } from "@/components/ui/Form"

import { useToast } from "@/components/ui/Toast"

import { NewOrderModal } from "./orders/NewOrderModal"

export function TabsPage() {
  const { data, unit, can, openTab, payTab, closeTab } = useWorkspace()

  const { notify } = useToast()

  const [selected, setSelected] = useState<Tab | null>(null)

  const [newOrder, setNewOrder] = useState(false)

  const [code, setCode] = useState("")

  const [customer, setCustomer] = useState("")

  const [table, setTable] = useState("")

  const [method, setMethod] = useState<PaymentMethod>("pix")

  const [amount, setAmount] = useState("")
  const [received, setReceived] = useState("")

  const tabs = useMemo(
    () =>
      data.tabs.filter(
        (tab) => tab.unitId === unit.id && tab.status === "open",
      ),
    [data.tabs, unit.id],
  )

  const current = selected
    ? (tabs.find((tab) => tab.id === selected.id) ?? null)
    : null

  const currentOrders = current
    ? data.orders.filter((order) => current.orderIds.includes(order.id))
    : []
  const tabsEnabled = unit.usesTabs !== false
  const cashOpen = (data.cashSessions ?? []).some((session) => session.unitId === unit.id && !session.closedAt)

  const create = async () => {
    const result = await openTab(
      code || null,
      customer || null,
      table ? Number(table) : null,
    )

    if (!result.ok || !result.tab)
      return notify({
        title: "Não foi possível abrir a comanda",
        description: result.ok ? "A comanda não foi retornada." : result.error,
        tone: "error",
      })

    setCode("")
    setCustomer("")
    setTable("")
    setSelected(result.tab)

    notify({ title: `Comanda ${result.tab.code} aberta` })
  }

  const pay = async () => {
    if (!current) return

    const cents = Math.round(Number(amount.replace(",", ".")) * 100)

    const receivedCents = method === "dinheiro" ? Math.round(Number((received || amount).replace(",", ".")) * 100) : 0
    const result = await payTab(
      current.id,
      method,
      cents,
      receivedCents,
    )

    if (!result.ok)
      return notify({
        title: "Pagamento não registrado",
        description: result.error,
        tone: "error",
      })

    setAmount("")
    setReceived("")

    notify({ title: "Pagamento registrado" })
  }

  const close = async () => {
    if (!current) return

    const result = await closeTab(current.id)

    if (!result.ok)
      return notify({
        title: "Não foi possível fechar",
        description: result.error,
        tone: "error",
      })

    setSelected(null)

    notify({ title: "Comanda fechada" })
  }

  return (
    <div className="animate-rise-in">
      <PageHeader
        title="Comandas"
        description={`Atendimento acumulado · ${unit.name}`}
      />
      {!tabsEnabled ? (
        <Card className="mb-5 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Comandas estão desabilitadas nesta unidade. Um responsável pode ativá-las em Configurações → Unidades.
        </Card>
      ) : null}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <div className="flex items-center justify-between border-b border-stone-100 p-4 sm:p-5">
            <h2 className="font-semibold text-stone-900">Comandas abertas</h2>
            <span className="text-sm text-stone-500">{tabs.length}</span>
          </div>
          {tabs.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title="Nenhuma comanda aberta"
              description="Abra uma comanda para acumular pedidos do mesmo atendimento."
            />
          ) : (
            <ul className="divide-y divide-stone-100">
              {tabs.map((tab) => (
                <li key={tab.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(tab)}
                    className={`flex w-full items-center gap-3 p-4 text-left hover:bg-stone-50 ${
                      current?.id === tab.id ? "bg-brand-50/50" : ""
                    }`}
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 font-semibold text-brand-700">
                      {tab.code}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-stone-900">
                        {tab.customerName || "Sem nome"}
                      </span>
                      <span className="block text-xs text-stone-500">
                        {tab.tableNumber ? `Mesa ${tab.tableNumber} · ` : ""}
                        {tab.orderIds.length} pedido(s)
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums text-stone-900">
                      {formatCurrency(tab.balance)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="h-fit p-4 sm:p-5">
          <h2 className="font-semibold text-stone-900">Abrir comanda</h2>
          <p className="mt-1 text-xs text-stone-500">
            O código deve ser único entre as comandas abertas.
          </p>
          <div className="mt-4 space-y-3">
            <Field label="Código ou número" htmlFor="tab-code">
              <Input
                id="tab-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="Ex.: 12 ou C-12"
              />
            </Field>
            <Field label="Nome do cliente" htmlFor="tab-customer">
              <Input
                id="tab-customer"
                value={customer}
                onChange={(event) => setCustomer(event.target.value)}
              />
            </Field>
            <Field label="Mesa (opcional)" htmlFor="tab-table">
              <Input
                id="tab-table"
                value={table}
                onChange={(event) =>
                  setTable(event.target.value.replace(/\D/g, ""))
                }
                inputMode="numeric"
              />
            </Field>
            <Button
              variant="primary"
              icon={Plus}
              className="w-full"
              onClick={create}
              disabled={!can("orders:create") || !tabsEnabled}
            >
              Abrir comanda
            </Button>
          </div>
        </Card>
      </div>
      {current ? (
        <Card className="mt-5 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-stone-900">
                Comanda {current.code}
              </h2>
              <p className="text-sm text-stone-500">
                {current.customerName || "Cliente não informado"} ·{" "}
                {currentOrders.length} pedido(s)
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-stone-500">Saldo devido</p>
              <p className="text-xl font-semibold tabular-nums">
                {formatCurrency(current.balance)}
              </p>
            </div>
          </div>
          <ul className="mt-4 divide-y divide-stone-100 rounded-lg border border-stone-200">
            {currentOrders.map((order) => (
              <li key={order.id} className="flex justify-between p-3 text-sm">
                <span>
                  Pedido #{order.number} ·{" "}
                  {order.items
                    .map((item) => `${item.quantity}× ${item.name}`)
                    .join(", ")}
                </span>
                <span className="font-medium tabular-nums">
                  {formatCurrency(order.total)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => setNewOrder(true)}
              disabled={!can("orders:create")}
            >
              Adicionar pedido
            </Button>
            <Select
              aria-label="Forma de pagamento"
              value={method}
              onChange={(event) =>
                setMethod(event.target.value as PaymentMethod)
              }
              className="w-36"
            >
              {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((item) => (
                <option key={item} value={item}>
                  {PAYMENT_LABELS[item]}
                </option>
              ))}
            </Select>
            <Input
              aria-label="Valor pago"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="Valor"
              inputMode="decimal"
              className="w-28"
            />
            {method === "dinheiro" ? (
              <Input
                aria-label="Valor recebido"
                value={received}
                onChange={(event) => setReceived(event.target.value)}
                placeholder="Recebido"
                inputMode="decimal"
                className="w-28"
              />
            ) : null}
            <Button onClick={pay} disabled={!amount || current.balance <= 0 || !cashOpen}>
              Registrar pagamento
            </Button>
            <Button
              variant="secondary"
              icon={Check}
              onClick={close}
              disabled={current.balance > 0}
            >
              Fechar comanda
            </Button>
          </div>
          {!cashOpen ? <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Abra o caixa antes de registrar recebimentos. A regra do servidor vale para Pix, cartões e dinheiro.</p> : null}
        </Card>
      ) : null}
      <NewOrderModal
        open={newOrder}
        tabId={current?.id}
        onClose={() => setNewOrder(false)}
      />
    </div>
  )
}
