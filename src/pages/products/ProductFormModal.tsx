import { useEffect, useState, type FormEvent } from 'react'
import type { Product } from '@/types'
import { productToForm, validateProductForm, EMPTY_PRODUCT_FORM, type ProductFormErrors, type ProductFormValues } from '@/services/products'
import { useWorkspace } from '@/services/store'
import { Button } from '@/components/ui/Button'
import { Field, Input, Switch, Textarea } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Overlay'
import { useToast } from '@/components/ui/Toast'

interface ProductFormModalProps {
  open: boolean
  product: Product | null
  onClose: () => void
}

export function ProductFormModal({ open, product, onClose }: ProductFormModalProps) {
  const { data, company, saveProduct } = useWorkspace()
  const { notify } = useToast()
  const [values, setValues] = useState<ProductFormValues>(EMPTY_PRODUCT_FORM)
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [submitted, setSubmitted] = useState(false)

  const categories = data.categories.filter((category) => category.companyId === company.id)
  const companyProducts = data.products.filter((item) => item.companyId === company.id)

  useEffect(() => {
    if (!open) return
    setValues(product ? productToForm(product, data.categories) : EMPTY_PRODUCT_FORM)
    setErrors({})
    setSubmitted(false)
    // Reinicia o formulário apenas ao abrir ou trocar de produto.
  }, [open, product])

  const change = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => {
    const next = { ...values, [key]: value }
    setValues(next)
    if (submitted) setErrors(validateProductForm(next, companyProducts, product?.id ?? null).errors)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    const result = validateProductForm(values, companyProducts, product?.id ?? null)
    setErrors(result.errors)
    if (!result.input) {
      const firstInvalid = Object.keys(result.errors)[0]
      if (firstInvalid) document.getElementById(`product-${firstInvalid}`)?.focus()
      return
    }
    const outcome = await saveProduct(result.input, product?.id ?? null)
    if (!outcome.ok) return notify({ title: 'Não foi possível salvar', description: outcome.error, tone: 'error' })
    notify({ title: product ? 'Produto atualizado' : 'Produto adicionado', description: outcome.product?.name })
    onClose()
  }

  const describedBy = (key: keyof ProductFormValues, hasHint = false) => (errors[key] ? `product-${key}-error` : hasHint ? `product-${key}-hint` : undefined)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? 'Editar produto' : 'Adicionar produto'}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="product-form" variant="primary">{product ? 'Salvar alterações' : 'Adicionar produto'}</Button>
        </>
      }
    >
      <form id="product-form" onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-3">
        <Field label="Nome" htmlFor="product-name" required error={errors.name} className="sm:col-span-2">
          <Input id="product-name" value={values.name} onChange={(event) => change('name', event.target.value)} invalid={!!errors.name} aria-describedby={describedBy('name')} placeholder="Ex.: Cappuccino" maxLength={80} autoFocus autoComplete="off" />
        </Field>
        <Field label="Preço" htmlFor="product-price" required error={errors.price}>
          <Input id="product-price" value={values.price} onChange={(event) => change('price', event.target.value)} invalid={!!errors.price} aria-describedby={describedBy('price')} leading="R$" inputMode="decimal" placeholder="0,00" autoComplete="off" />
        </Field>
        <Field label="Categoria" htmlFor="product-categoryName" error={errors.categoryName} hint="Escolha uma existente ou digite uma nova." className="sm:col-span-3">
          <Input id="product-categoryName" list="product-categories" value={values.categoryName} onChange={(event) => change('categoryName', event.target.value)} invalid={!!errors.categoryName} aria-describedby={describedBy('categoryName', true)} placeholder="Ex.: Bebidas" autoComplete="off" />
          <datalist id="product-categories">
            {categories.map((category) => (
              <option key={category.id} value={category.name} />
            ))}
          </datalist>
        </Field>
        <Field label="Descrição" htmlFor="product-description" error={errors.description} className="sm:col-span-3">
          <Textarea id="product-description" value={values.description} onChange={(event) => change('description', event.target.value)} invalid={!!errors.description} aria-describedby={describedBy('description')} placeholder="Ingredientes ou tamanho da porção" rows={2} />
        </Field>
        <div className="flex items-center justify-between gap-4 rounded-lg border border-stone-200 px-3.5 py-3 sm:col-span-3">
          <div>
            <label htmlFor="product-active" className="text-[13px] font-medium text-stone-800">Disponível para venda</label>
            <p className="text-xs text-stone-500">{values.active ? 'Aparece ao registrar pedidos.' : 'Não aparece ao registrar pedidos.'}</p>
          </div>
          <Switch id="product-active" checked={values.active} onChange={(checked) => change('active', checked)} label="Disponível para venda" />
        </div>
      </form>
    </Modal>
  )
}
