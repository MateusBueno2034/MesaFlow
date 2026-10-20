import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from 'lucide-react'
import type { ProductInput } from '@/types'
import { cn } from '@/lib/cn'
import { pluralize } from '@/lib/format'
import { navigate } from '@/lib/router'
import { validateCompanyName, validateUnit, type UnitFormValues } from '@/services/company'
import { EMPTY_PRODUCT_FORM, isBlankProductForm, validateProductForm, type ProductFormErrors, type ProductFormValues } from '@/services/products'
import { useAppStore } from '@/services/store'
import { Button, IconButton } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Form'
import { useToast } from '@/components/ui/Toast'
import { AccessShell } from './AccessPage'

const STEPS = ['Empresa', 'Unidade', 'Produtos', 'Pronto']

function Steps({ current }: { current: number }) {
  return (
    <ol className="mb-7 flex items-center gap-2" aria-label="Etapas da configuração">
      {STEPS.map((label, index) => {
        const done = index < current
        const active = index === current
        return (
          <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={active ? 'step' : undefined}>
            <span className={cn('h-1 rounded-full', done || active ? 'bg-brand-600' : 'bg-stone-200')} />
            <span className={cn('flex items-center gap-1 text-xs', active ? 'font-medium text-stone-900' : done ? 'text-stone-600' : 'text-stone-400')}>
              {done ? <Check size={12} aria-hidden /> : null}
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function OnboardingPage({ onCancel }: { onCancel: () => void }) {
  const { createCompany, createRemoteCompany, enterCompany, supabaseConfigured } = useAppStore()
  const { notify } = useToast()
  const [step, setStep] = useState(0)
  const [companyName, setCompanyName] = useState('')
  const [companyError, setCompanyError] = useState<string | null>(null)
  const [unit, setUnit] = useState<UnitFormValues>({ name: 'Unidade principal', address: '' })
  const [unitErrors, setUnitErrors] = useState<Partial<Record<keyof UnitFormValues, string>>>({})
  const [rows, setRows] = useState<ProductFormValues[]>([{ ...EMPTY_PRODUCT_FORM }])
  const [rowErrors, setRowErrors] = useState<ProductFormErrors[]>([])
  const [created, setCreated] = useState<{ companyId: string; products: number } | null>(null)

  const submitCompany = (event: FormEvent) => {
    event.preventDefault()
    const error = validateCompanyName(companyName)
    setCompanyError(error)
    if (!error) setStep(1)
  }

  const submitUnit = (event: FormEvent) => {
    event.preventDefault()
    const errors = validateUnit(unit, [], null)
    setUnitErrors(errors)
    if (Object.keys(errors).length === 0) setStep(2)
  }

  const finish = async (products: ProductInput[]) => {
    const result = supabaseConfigured ? await createRemoteCompany({ companyName, unit, products }) : createCompany({ companyName, unit, products })
    if (!result.ok || !result.companyId) return notify({ title: 'Não foi possível criar a empresa', description: result.ok ? undefined : result.error, tone: 'error' })
    setCreated({ companyId: result.companyId, products: products.length })
    setStep(3)
  }

  const submitProducts = (event: FormEvent) => {
    event.preventDefault()
    const inputs: ProductInput[] = []
    const errors: ProductFormErrors[] = rows.map((row) => {
      if (isBlankProductForm(row)) return {}
      const result = validateProductForm(row, [], null)
      const rowError = { ...result.errors }
      if (result.input && inputs.some((item) => item.name.toLowerCase() === result.input?.name.toLowerCase())) rowError.name = 'Nome repetido na lista.'
      else if (result.input) inputs.push(result.input)
      return rowError
    })
    setRowErrors(errors)
    if (errors.some((item) => Object.keys(item).length > 0)) return
    void finish(inputs)
  }

  const updateRow = (index: number, key: keyof ProductFormValues, value: string) => setRows((current) => current.map((row, position) => (position === index ? { ...row, [key]: value } : row)))

  return (
    <AccessShell>
      <Steps current={step} />

      {step === 0 ? (
        <form onSubmit={submitCompany} noValidate>
          <h2 className="text-xl font-semibold tracking-tight text-stone-900">Qual é o nome da sua empresa?</h2>
          <p className="mt-1 text-sm text-stone-500">É o nome que aparece no sistema. Você pode mudar depois.</p>
          <Field label="Nome da empresa" htmlFor="company-name" required error={companyError ?? undefined} className="mt-5">
            <Input id="company-name" value={companyName} onChange={(event) => setCompanyName(event.target.value)} invalid={!!companyError} placeholder="Ex.: Café da Praça" autoFocus autoComplete="organization" />
          </Field>
          <div className="mt-6 flex justify-between gap-2">
            <Button variant="ghost" icon={ArrowLeft} onClick={onCancel}>Voltar</Button>
            <Button type="submit" variant="primary" iconRight={ArrowRight}>Continuar</Button>
          </div>
        </form>
      ) : null}

      {step === 1 ? (
        <form onSubmit={submitUnit} noValidate>
          <h2 className="text-xl font-semibold tracking-tight text-stone-900">Cadastre a primeira unidade</h2>
          <p className="mt-1 text-sm text-stone-500">Unidade é cada loja ou ponto de venda. Se você tem só um, mantenha o nome sugerido.</p>
          <div className="mt-5 space-y-4">
            <Field label="Nome da unidade" htmlFor="unit-name" required error={unitErrors.name}>
              <Input id="unit-name" value={unit.name} onChange={(event) => setUnit({ ...unit, name: event.target.value })} invalid={!!unitErrors.name} autoFocus />
            </Field>
            <Field label="Endereço" htmlFor="unit-address" error={unitErrors.address}>
              <Input id="unit-address" value={unit.address} onChange={(event) => setUnit({ ...unit, address: event.target.value })} invalid={!!unitErrors.address} placeholder="Ex.: Rua das Flores, 120" autoComplete="street-address" />
            </Field>
          </div>
          <div className="mt-6 flex justify-between gap-2">
            <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(0)}>Voltar</Button>
            <Button type="submit" variant="primary" iconRight={ArrowRight}>Continuar</Button>
          </div>
        </form>
      ) : null}

      {step === 2 ? (
        <form onSubmit={submitProducts} noValidate>
          <h2 className="text-xl font-semibold tracking-tight text-stone-900">Adicione seus primeiros produtos</h2>
          <p className="mt-1 text-sm text-stone-500">Só nome e preço. Você pode pular e cadastrar depois em Produtos.</p>
          <ul className="mt-5 space-y-3">
            {rows.map((row, index) => (
              <li key={index} className="grid grid-cols-[1fr_7rem_auto] items-start gap-2">
                <div>
                  <label htmlFor={`row-name-${index}`} className="sr-only">Nome do produto {index + 1}</label>
                  <Input id={`row-name-${index}`} value={row.name} onChange={(event) => updateRow(index, 'name', event.target.value)} invalid={!!rowErrors[index]?.name} placeholder="Nome, ex.: Cappuccino" autoFocus={index === rows.length - 1 && index > 0} />
                  {rowErrors[index]?.name ? <p className="mt-1 text-xs text-rose-600">{rowErrors[index]?.name}</p> : null}
                </div>
                <div>
                  <label htmlFor={`row-price-${index}`} className="sr-only">Preço do produto {index + 1}</label>
                  <Input id={`row-price-${index}`} value={row.price} onChange={(event) => updateRow(index, 'price', event.target.value)} invalid={!!rowErrors[index]?.price} leading="R$" inputMode="decimal" placeholder="0,00" />
                  {rowErrors[index]?.price ? <p className="mt-1 text-xs text-rose-600">{rowErrors[index]?.price}</p> : null}
                </div>
                <IconButton icon={Trash2} label={`Remover linha ${index + 1}`} disabled={rows.length === 1} onClick={() => { setRows(rows.filter((_, position) => position !== index)); setRowErrors(rowErrors.filter((_, position) => position !== index)) }} className="mt-0.5" />
              </li>
            ))}
          </ul>
          <Button variant="ghost" size="sm" icon={Plus} className="mt-2" onClick={() => setRows([...rows, { ...EMPTY_PRODUCT_FORM }])} disabled={rows.length >= 10}>Adicionar outro</Button>
          <div className="mt-6 flex flex-col-reverse justify-between gap-2 sm:flex-row">
            <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(1)}>Voltar</Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button onClick={() => finish([])}>Pular por enquanto</Button>
              <Button type="submit" variant="primary" iconRight={ArrowRight}>Salvar e continuar</Button>
            </div>
          </div>
        </form>
      ) : null}

      {step === 3 && created ? (
        <div>
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <Check size={22} aria-hidden />
          </span>
          <h2 className="mt-4 text-xl font-semibold tracking-tight text-stone-900">Tudo pronto</h2>
          <dl className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm">
            <div className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-stone-500">Empresa</dt><dd className="font-medium text-stone-900">{companyName.trim()}</dd></div>
            <div className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-stone-500">Unidade</dt><dd className="font-medium text-stone-900">{unit.name.trim()}</dd></div>
            <div className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-stone-500">Produtos</dt><dd className="font-medium text-stone-900">{created.products ? pluralize(created.products, 'produto', 'produtos') : 'Nenhum por enquanto'}</dd></div>
          </dl>
          <Button
            variant="primary"
            size="lg"
            className="mt-6 w-full"
            iconRight={ArrowRight}
            onClick={() => {
              const result = enterCompany(created.companyId)
              if (!result.ok) return notify({ title: 'Não foi possível entrar', description: result.error, tone: 'error' })
              navigate('/inicio', { replace: true })
            }}
          >
            Acessar o sistema
          </Button>
        </div>
      ) : null}
    </AccessShell>
  )
}
