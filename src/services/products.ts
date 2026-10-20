import type { Category, Product, ProductInput } from '@/types'
import { createId } from '@/lib/id'
import { centsToInput, parseCurrencyInput } from '@/lib/format'

export interface ProductFormValues {
  name: string
  price: string
  categoryName: string
  description: string
  active: boolean
}

export type ProductFormErrors = Partial<Record<keyof ProductFormValues, string>>

export const EMPTY_PRODUCT_FORM: ProductFormValues = { name: '', price: '', categoryName: '', description: '', active: true }

export function productToForm(product: Product, categories: Category[]): ProductFormValues {
  return {
    name: product.name,
    price: centsToInput(product.price),
    categoryName: categories.find((category) => category.id === product.categoryId)?.name ?? '',
    description: product.description,
    active: product.active,
  }
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
}

export function isBlankProductForm(values: ProductFormValues): boolean {
  return !values.name.trim() && !values.price.trim() && !values.categoryName.trim() && !values.description.trim()
}

/** Valida o formulário. Apenas nome e preço são obrigatórios. */
export function validateProductForm(values: ProductFormValues, products: Product[], editingId: string | null): { errors: ProductFormErrors; input: ProductInput | null } {
  const errors: ProductFormErrors = {}
  const name = values.name.trim().replace(/\s+/g, ' ')
  const others = products.filter((product) => product.id !== editingId)

  if (name.length < 2) errors.name = 'Informe um nome com pelo menos 2 caracteres.'
  else if (name.length > 60) errors.name = 'Use no máximo 60 caracteres.'
  else if (others.some((product) => normalize(product.name) === normalize(name))) errors.name = 'Já existe um produto com este nome.'

  const price = parseCurrencyInput(values.price)
  if (values.price.trim() === '') errors.price = 'Informe o preço.'
  else if (price === null) errors.price = 'Use um valor como 12,90.'
  else if (price <= 0) errors.price = 'O preço deve ser maior que zero.'
  else if (price > 999_999) errors.price = 'O preço máximo é R$ 9.999,99.'

  if (values.categoryName.trim().length > 30) errors.categoryName = 'Use no máximo 30 caracteres.'
  if (values.description.trim().length > 160) errors.description = 'Use no máximo 160 caracteres.'

  if (Object.keys(errors).length > 0 || price === null) return { errors, input: null }
  return { errors, input: { name, price, categoryName: values.categoryName.trim(), description: values.description.trim(), active: values.active } }
}

/** Código interno gerado automaticamente (ex.: BEB-004). */
export function generateSku(categoryId: string | null, categories: Category[], products: Product[]): string {
  const category = categories.find((item) => item.id === categoryId)
  const letters = (category?.name ?? 'PRD').normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()
  const prefix = letters.length === 3 ? letters : 'PRD'
  const used = new Set(products.map((product) => product.sku))
  let sequence = 1
  while (used.has(`${prefix}-${String(sequence).padStart(3, '0')}`)) sequence++
  return `${prefix}-${String(sequence).padStart(3, '0')}`
}

export function createProduct(input: ProductInput, companyId: string, categoryId: string | null, categories: Category[], products: Product[], now: number): Product {
  return {
    id: createId('prd'),
    companyId,
    categoryId,
    name: input.name,
    sku: generateSku(categoryId, categories, products),
    description: input.description,
    price: input.price,
    prepTimeMinutes: null,
    active: input.active,
    createdAt: now,
    updatedAt: now,
  }
}

export function updateProduct(product: Product, input: ProductInput, categoryId: string | null, now: number): Product {
  return { ...product, name: input.name, description: input.description, price: input.price, active: input.active, categoryId, updatedAt: now }
}

export type ProductStatusFilter = 'todos' | 'ativos' | 'inativos'

export interface ProductFilters {
  search: string
  /** 'todas', 'sem' (sem categoria) ou o id da categoria. */
  categoryId: string
  status: ProductStatusFilter
}

export function filterProducts(products: Product[], filters: ProductFilters): Product[] {
  const query = normalize(filters.search)
  return products
    .filter(
      (product) =>
        (filters.categoryId === 'todas' || (filters.categoryId === 'sem' ? product.categoryId === null : product.categoryId === filters.categoryId)) &&
        (filters.status === 'todos' || (filters.status === 'ativos' ? product.active : !product.active)) &&
        (!query || normalize(product.name).includes(query) || product.sku.toLowerCase().includes(query)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}
