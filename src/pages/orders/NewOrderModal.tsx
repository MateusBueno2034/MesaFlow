import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Minus, Package, Plus } from 'lucide-react'
import type { Order, OrderChannel, PaymentMethod } from '@/types'
import { cn } from '@/lib/cn'
import { formatCurrency } from '@/lib/format'
import { CHANNEL_LABELS, PAYMENT_LABELS } from '@/lib/labels'
import { navigate } from '@/lib/router'
import { EMPTY_NEW_ORDER, calculateTotals, validateNewOrder, type NewOrderErrors, type NewOrderValues } from '@/services/orders'
import { useWorkspace } from '@/services/store'
import { Button, IconButton } from '@/components/ui/Button'
import { CHANNEL_ICONS, EmptyState } from '@/components/ui/Feedback'
import { Field, Input, SearchInput, Select } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Overlay'
import { useToast } from '@/components/ui/Toast'

interface NewOrderModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (order: Order) => void
  tabId?: string
}

export function NewOrderModal({ open, onClose, onCreated, tabId }: NewOrderModalProps) {
  const { data, company, createOrder, addOrderToTab } = useWorkspace()
  const { notify } = useToast()
  const [values, setValues] = useState<NewOrderValues>(EMPTY_NEW_ORDER)
  const [errors, setErrors] = useState<NewOrderErrors>({})
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!open) return
    setValues(EMPTY_NEW_ORDER)
    setErrors({})
    setSearch('')
  }, [open])

  const products = useMemo(() => data.products.filter((product) => product.companyId === company.id && product.active).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [data.products, company.id])
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    return query ? products.filter((product) => product.name.toLowerCase().includes(query)) : products
  }, [products, search])

  const selected = products.filter((product) => (values.quantities[product.id] ?? 0) > 0)
  const totals = calculateTotals(selected.map((product) => ({ unitPrice: product.price, quantity: values.quantities[product.id] })), values.channel === 'mesa' && values.serviceFee)

  const setQuantity = (productId: string, quantity: number) => {
    setValues((current) => ({ ...current, quantities: { ...current.quantities, [productId]: Math.max(0, Math.min(99, quantity)) } }))
    if (errors.items) setErrors((current) => ({ ...current, items: undefined }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const result = validateNewOrder(values)
    setErrors(result.errors)
    if (!result.input) return
    const outcome = tabId ? await addOrderToTab(tabId, result.input) : await createOrder(result.input)
    if (!outcome.ok || !outcome.order) return notify({ title: 'Não foi possível registrar o pedido', description: outcome.ok ? undefined : outcome.error, tone: 'error' })
    notify({ title: `Pedido #${outcome.order.number} registrado`, description: formatCurrency(outcome.order.total) })
    onCreated?.(outcome.order)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novo pedido"
      size="lg"
      footer={
        products.length > 0 ? (
          <>
            <Button onClick={onClose}>Cancelar</Button>
            <Button type="submit" form="new-order-form" variant="primary">Registrar pedido · {formatCurrency(totals.total)}</Button>
          </>
        ) : undefined
      }
    >
      {products.length === 0 ? (
        <EmptyState
          compact
          icon={Package}
          title="Nenhum produto disponível"
          description="Para registrar pedidos, adicione pelo menos um produto ativo."
          action={<Button variant="primary" icon={Plus} onClick={() => { onClose(); navigate('/produtos?novo=1') }}>Adicionar produto</Button>}
        />
      ) : (
        <form id="new-order-form" onSubmit={handleSubmit} noValidate className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-stone-700">Como o cliente vai receber?</legend>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(CHANNEL_LABELS) as OrderChannel[]).map((channel) => {
                const Icon = CHANNEL_ICONS[channel]
                const checked = values.channel === channel
                return (
                  <label key={channel} className={cn('flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500/40', checked ? 'border-brand-500 bg-brand-50/60 font-medium text-brand-800 ring-1 ring-brand-500' : 'border-stone-200 text-stone-600 hover:bg-stone-50')}>
                    <input type="radio" name="channel" value={channel} checked={checked} onChange={() => setValues({ ...values, channel })} className="sr-only" />
                    <Icon size={17} aria-hidden />
                    {CHANNEL_LABELS[channel]}
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            {values.channel === 'mesa' ? (
              <Field label="Número da mesa" htmlFor="order-table" required error={errors.tableNumber}>
                <Input id="order-table" value={values.tableNumber} onChange={(event) => setValues({ ...values, tableNumber: event.target.value.replace(/\D/g, '') })} invalid={!!errors.tableNumber} inputMode="numeric" placeholder="Ex.: 7" />
              </Field>
            ) : null}
            <Field label="Nome do cliente" htmlFor="order-customer" error={errors.customerName}>
              <Input id="order-customer" value={values.customerName} onChange={(event) => setValues({ ...values, customerName: event.target.value })} invalid={!!errors.customerName} autoComplete="off" />
            </Field>
            <Field label="Pagamento" htmlFor="order-payment">
              <Select id="order-payment" value={values.payment} onChange={(event) => setValues({ ...values, payment: event.target.value as PaymentMethod | '' })}>
                <option value="">Definir depois</option>
                {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((method) => (
                  <option key={method} value={method}>{PAYMENT_LABELS[method]}</option>
                ))}
              </Select>
            </Field>
          </div>

          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-stone-700">Produtos</legend>
            {products.length > 8 ? <SearchInput label="Buscar produto" value={search} onChange={setSearch} placeholder="Buscar produto" className="mb-2" /> : null}
            <ul className={cn('max-h-64 divide-y divide-stone-100 overflow-y-auto rounded-lg border', errors.items ? 'border-rose-300' : 'border-stone-200')}>
              {visible.map((product) => {
                const quantity = values.quantities[product.id] ?? 0
                return (
                  <li key={product.id} className={cn('flex items-center gap-3 px-3 py-2', quantity > 0 && 'bg-brand-50/40')}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-stone-800">{product.name}</span>
                      <span className="block text-xs text-stone-500 tabular-nums">{formatCurrency(product.price)}</span>
                    </span>
                    {quantity > 0 ? (
                      <span className="flex items-center gap-1">
                        <IconButton icon={Minus} size="sm" label={`Diminuir ${product.name}`} onClick={() => setQuantity(product.id, quantity - 1)} />
                        <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-label={`Quantidade de ${product.name}`}>{quantity}</span>
                        <IconButton icon={Plus} size="sm" label={`Aumentar ${product.name}`} onClick={() => setQuantity(product.id, quantity + 1)} />
                      </span>
                    ) : (
                      <Button size="sm" icon={Plus} onClick={() => setQuantity(product.id, 1)} aria-label={`Adicionar ${product.name}`}>Adicionar</Button>
                    )}
                  </li>
                )
              })}
              {visible.length === 0 ? <li className="px-3 py-4 text-center text-[13px] text-stone-500">Nenhum produto encontrado.</li> : null}
            </ul>
            {errors.items ? <p className="mt-1.5 text-xs text-rose-600">{errors.items}</p> : null}
          </fieldset>

          <div className="rounded-lg bg-stone-50 px-3.5 py-3 text-sm">
            {selected.length === 0 ? <p className="text-stone-500">Nenhum produto adicionado.</p> : (
              <ul className="mb-2 space-y-1">
                {selected.map((product) => (
                  <li key={product.id} className="flex justify-between gap-3 text-stone-700">
                    <span className="truncate">{values.quantities[product.id]}× {product.name}</span>
                    <span className="tabular-nums">{formatCurrency(product.price * values.quantities[product.id])}</span>
                  </li>
                ))}
              </ul>
            )}
            {values.channel === 'mesa' ? (
              <label className="flex items-center justify-between gap-3 border-t border-stone-200 pt-2 text-stone-600">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={values.serviceFee} onChange={(event) => setValues({ ...values, serviceFee: event.target.checked })} className="h-4 w-4 accent-brand-600" />
                  Taxa de serviço (10%)
                </span>
                <span className="tabular-nums">{formatCurrency(totals.serviceFee)}</span>
              </label>
            ) : null}
            <p className="mt-2 flex justify-between border-t border-stone-200 pt-2 font-semibold text-stone-900">
              <span>Total</span>
              <span className="tabular-nums">{formatCurrency(totals.total)}</span>
            </p>
          </div>
        </form>
      )}
    </Modal>
  )
}
