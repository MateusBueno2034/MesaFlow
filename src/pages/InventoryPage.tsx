import { useState } from 'react'
import { PackagePlus, Warehouse } from 'lucide-react'
import { formatNumber } from '@/lib/format'
import { useWorkspace } from '@/services/store'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, PageHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/Feedback'
import { Field, Input, Select } from '@/components/ui/Form'
import { useToast } from '@/components/ui/Toast'

export function InventoryPage() {
  const { data, unit, can, adjustInventory } = useWorkspace()
  const { notify } = useToast()
  const [values, setValues] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [type, setType] = useState('adjustment')
  if (!can('inventory:manage')) return <EmptyState icon={Warehouse} title="Estoque restrito" description="Seu perfil não possui permissão para ajustar o estoque desta unidade." />
  const stock = data.inventory ?? []
  return (
    <div className="animate-rise-in">
      <PageHeader title="Estoque" description={`Saldo por produto · ${unit.name}`} />
      <Card>
        <CardHeader title="Saldos e ajustes" description="Toda alteração passa pela operação atômica de estoque do servidor." />
        {data.products.filter((product) => product.companyId === unit.companyId).length ? <ul className="divide-y divide-stone-100 border-t border-stone-100">{data.products.filter((product) => product.companyId === unit.companyId).map((product) => {
          const item = stock.find((entry) => entry.unitId === unit.id && entry.productId === product.id)
          const value = values[product.id] ?? ''
          return <li key={product.id} className="grid gap-3 px-5 py-3 sm:grid-cols-[1fr_8rem_9rem_1fr_auto] sm:items-end"><div><p className="font-medium">{product.name}</p><p className="text-xs text-stone-500">Saldo: {formatNumber(item?.quantity ?? 0)}</p></div><Field label="Quantidade" htmlFor={`stock-${product.id}`}><Input id={`stock-${product.id}`} inputMode="decimal" value={value} onChange={(event) => setValues({ ...values, [product.id]: event.target.value })} placeholder="0" /></Field><Field label="Operação" htmlFor={`stock-type-${product.id}`}><Select id={`stock-type-${product.id}`} value={type} onChange={(event) => setType(event.target.value)}><option value="purchase">Entrada</option><option value="sale">Saída</option><option value="adjustment">Ajuste</option><option value="loss">Perda</option><option value="return">Devolução</option></Select></Field><Field label="Motivo" htmlFor={`stock-reason-${product.id}`}><Input id={`stock-reason-${product.id}`} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Motivo" /></Field><Button icon={PackagePlus} onClick={async () => { const quantity = Number(value.replace(',', '.')); const delta = type === 'sale' || type === 'loss' ? -Math.abs(quantity) : Math.abs(quantity); const result = await adjustInventory(product.id, delta, type, reason); notify(result.ok ? { title: 'Estoque atualizado' } : { title: 'Não foi possível ajustar', description: result.error, tone: 'error' }); if (result.ok) setValues({ ...values, [product.id]: '' }) }}>Aplicar</Button></li>
        })}</ul> : <EmptyState icon={Warehouse} title="Nenhum produto cadastrado" />}
      </Card>
    </div>
  )
}
