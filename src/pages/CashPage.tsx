import { useMemo, useState } from 'react'
import { Banknote, Plus, LockKeyhole } from 'lucide-react'
import { formatCurrency, formatDateTime } from '@/lib/format'
import { useWorkspace } from '@/services/store'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, PageHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/Feedback'
import { Field, Input, Select } from '@/components/ui/Form'
import { useToast } from '@/components/ui/Toast'

const toCents = (value: string) => Math.round(Number(value.replace(',', '.')) * 100)

export function CashPage() {
  const { data, unit, can, openCashSession, recordCashMovement, closeCashSession } = useWorkspace()
  const { notify } = useToast()
  const [amount, setAmount] = useState('')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementType, setMovementType] = useState('withdrawal')
  const [description, setDescription] = useState('')
  const [closingAmount, setClosingAmount] = useState('')
  const sessions = (data.cashSessions ?? []).filter((item) => item.unitId === unit.id)
  const current = sessions.find((item) => !item.closedAt) ?? null
  const movements = (data.cashMovements ?? []).filter((item) => item.cashSessionId === current?.id)
  const expected = useMemo(() => (current ? movements.filter((item) => item.type !== 'closing').reduce((sum, item) => sum + item.amount, 0) : 0), [current, movements])
  const submit = async (action: () => Promise<{ ok: true } | { ok: false; error: string }>, success: string) => {
    const result = await action()
    notify(result.ok ? { title: success } : { title: 'Não foi possível concluir', description: result.error, tone: 'error' })
    return result
  }
  if (!can('cash:manage')) return <EmptyState icon={Banknote} title="Caixa restrito" description="Seu perfil não possui permissão para operar o caixa desta unidade." />
  return (
    <div className="animate-rise-in">
      <PageHeader title="Caixa" description={`Movimentações da unidade ${unit.name}`} />
      {!current ? (
        <Card>
          <CardHeader title="Abrir caixa" description="A abertura é registrada no servidor e libera os recebimentos da unidade." />
          <div className="flex max-w-sm items-end gap-3 border-t border-stone-100 p-5">
            <Field label="Saldo inicial" htmlFor="cash-opening"><Input id="cash-opening" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" /></Field>
            <Button variant="primary" onClick={() => submit(() => openCashSession(toCents(amount || '0')), 'Caixa aberto')}>Abrir caixa</Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader title="Caixa aberto" description={`Aberto em ${formatDateTime(current.openedAt)}`} />
            <div className="grid gap-4 border-t border-stone-100 p-5 sm:grid-cols-3">
              <div><p className="text-xs text-stone-500">Saldo esperado</p><p className="text-2xl font-semibold">{formatCurrency(expected)}</p></div>
              <div><p className="text-xs text-stone-500">Saldo inicial</p><p className="text-lg font-medium">{formatCurrency(current.openingAmount)}</p></div>
              <div className="flex items-end gap-2"><Input aria-label="Valor contado" inputMode="decimal" value={closingAmount} onChange={(event) => setClosingAmount(event.target.value)} placeholder="Valor contado" /><Button icon={LockKeyhole} onClick={() => submit(() => closeCashSession(current.id, toCents(closingAmount)), 'Caixa fechado')}>Fechar</Button></div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Registrar movimentação" description="Use valores positivos para entradas e negativos para saídas." />
            <div className="grid gap-3 border-t border-stone-100 p-5 sm:grid-cols-[10rem_10rem_1fr_auto] sm:items-end">
              <Field label="Tipo" htmlFor="cash-type"><Select id="cash-type" value={movementType} onChange={(event) => setMovementType(event.target.value)}><option value="withdrawal">Saída</option><option value="supply">Entrada</option><option value="adjustment">Ajuste</option></Select></Field>
              <Field label="Valor" htmlFor="cash-movement"><Input id="cash-movement" inputMode="decimal" value={movementAmount} onChange={(event) => setMovementAmount(event.target.value)} placeholder="0,00" /></Field>
              <Field label="Motivo" htmlFor="cash-reason"><Input id="cash-reason" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ex.: troco" /></Field>
              <Button icon={Plus} onClick={() => submit(() => recordCashMovement(current.id, movementType, movementType === 'withdrawal' ? -Math.abs(toCents(movementAmount)) : Math.abs(toCents(movementAmount)), description), 'Movimentação registrada')}>Registrar</Button>
            </div>
            {movements.length ? <ul className="divide-y divide-stone-100 border-t border-stone-100">{movements.slice().reverse().map((item) => <li key={item.id} className="flex justify-between px-5 py-3 text-sm"><span>{item.description || item.type}</span><span className="tabular-nums">{formatCurrency(item.amount)}</span></li>)}</ul> : <EmptyState compact icon={Banknote} title="Nenhuma movimentação manual" />}
          </Card>
          {sessions.some((item) => item.closedAt) ? <Card><CardHeader title="Sessões anteriores" description="Histórico de fechamentos desta unidade." /><ul className="divide-y divide-stone-100 border-t border-stone-100">{sessions.filter((item) => item.closedAt).slice().reverse().map((item) => <li key={item.id} className="flex justify-between px-5 py-3 text-sm"><span>{formatDateTime(item.closedAt ?? item.openedAt)}</span><span className="tabular-nums">{formatCurrency(item.closingAmount ?? 0)}</span></li>)}</ul></Card> : null}
        </div>
      )}
    </div>
  )
}
