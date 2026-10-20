import type { AppData, Category, Product, ProductInput, Unit } from '@/types'
import { createId } from '@/lib/id'
import { createProduct } from './products'

// Operações sobre empresa, unidades e equipe no conjunto de dados do usuário.

export interface UnitFormValues {
  name: string
  address: string
}

export function validateCompanyName(value: string): string | null {
  const name = value.trim()
  if (name.length < 2) return 'Informe um nome com pelo menos 2 caracteres.'
  if (name.length > 60) return 'Use no máximo 60 caracteres.'
  return null
}

export function validateUnit(values: UnitFormValues, units: Unit[], editingId: string | null): Partial<Record<keyof UnitFormValues, string>> {
  const errors: Partial<Record<keyof UnitFormValues, string>> = {}
  const name = values.name.trim()
  if (name.length < 2) errors.name = 'Informe um nome com pelo menos 2 caracteres.'
  else if (name.length > 40) errors.name = 'Use no máximo 40 caracteres.'
  else if (units.some((unit) => unit.id !== editingId && unit.name.toLowerCase() === name.toLowerCase())) errors.name = 'Já existe uma unidade com este nome.'
  if (values.address.trim().length > 120) errors.address = 'Use no máximo 120 caracteres.'
  return errors
}

/** Cria a pessoa usuária local (sem verificação de identidade). */
export function createLocalUser(data: AppData, name: string): AppData {
  const user = { id: createId('usr'), name: name.trim().replace(/\s+/g, ' '), email: null }
  return { ...data, users: [...data.users, user], currentUserId: user.id }
}

export interface NewCompanyInput {
  companyName: string
  unit: UnitFormValues
  products: ProductInput[]
}

/** Configuração inicial: empresa, primeira unidade, vínculo de proprietário e produtos opcionais. */
export function createCompany(data: AppData, input: NewCompanyInput, now: number): { data: AppData; companyId: string; unitId: string } {
  if (!data.currentUserId) throw new Error('É preciso identificar a pessoa usuária antes de criar uma empresa.')
  const companyId = createId('cmp')
  const unitId = createId('unt')
  let categories: Category[] = []
  const products: Product[] = []
  for (const productInput of input.products) {
    const resolved = resolveCategory(productInput.categoryName, companyId, categories)
    categories = resolved.categories
    products.push(createProduct(productInput, companyId, resolved.categoryId, categories, products, now))
  }
  return {
    companyId,
    unitId,
    data: {
      ...data,
      companies: [...data.companies, { id: companyId, name: input.companyName.trim(), createdAt: now }],
      units: [...data.units, { id: unitId, companyId, name: input.unit.name.trim(), address: input.unit.address.trim(), usesTabs: false, usesTables: false }],
      memberships: [...data.memberships, { id: createId('mbr'), userId: data.currentUserId, companyId, role: 'proprietario', title: 'Responsável pela empresa', unitIds: [unitId] }],
      categories: [...data.categories, ...categories],
      products: [...data.products, ...products],
    },
  }
}

/** Encontra a categoria pelo nome (sem diferenciar maiúsculas) ou cria uma nova. */
export function resolveCategory(name: string, companyId: string, categories: Category[]): { categoryId: string | null; categories: Category[] } {
  const clean = name.trim().replace(/\s+/g, ' ')
  if (!clean) return { categoryId: null, categories }
  const existing = categories.find((category) => category.companyId === companyId && category.name.toLowerCase() === clean.toLowerCase())
  if (existing) return { categoryId: existing.id, categories }
  const category: Category = { id: createId('cat'), companyId, name: clean.charAt(0).toUpperCase() + clean.slice(1) }
  return { categoryId: category.id, categories: [...categories, category] }
}

export function addUnit(data: AppData, companyId: string, values: UnitFormValues): { data: AppData; unit: Unit } {
  const unit: Unit = { id: createId('unt'), companyId, name: values.name.trim(), address: values.address.trim(), usesTabs: false, usesTables: false }
  // Pessoas proprietárias passam a ter acesso à nova unidade.
  const memberships = data.memberships.map((membership) =>
    membership.companyId === companyId && membership.role === 'proprietario' ? { ...membership, unitIds: [...membership.unitIds, unit.id] } : membership,
  )
  return { unit, data: { ...data, units: [...data.units, unit], memberships } }
}
