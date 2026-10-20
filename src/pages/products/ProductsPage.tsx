import { useEffect, useMemo, useState } from 'react'
import { Lock, Package, Pencil, Plus, SearchX } from 'lucide-react'
import type { Product } from '@/types'
import { cn } from '@/lib/cn'
import { formatCurrency, pluralize } from '@/lib/format'
import { navigate, useRoute } from '@/lib/router'
import { filterProducts, type ProductFilters, type ProductStatusFilter } from '@/services/products'
import { useWorkspace } from '@/services/store'
import { Button, IconButton } from '@/components/ui/Button'
import { Card, PageHeader } from '@/components/ui/Card'
import { Badge, EmptyState } from '@/components/ui/Feedback'
import { SearchInput, Select, Switch } from '@/components/ui/Form'
import { Table, Td, Th } from '@/components/ui/Table'
import { useToast } from '@/components/ui/Toast'
import { ProductFormModal } from './ProductFormModal'

const DEFAULT_FILTERS: ProductFilters = { search: '', categoryId: 'todas', status: 'todos' }

export function ProductsPage() {
  const { data, company, can, setProductActive } = useWorkspace()
  const { notify } = useToast()
  const route = useRoute()
  const [filters, setFilters] = useState<ProductFilters>(DEFAULT_FILTERS)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const canEdit = can('products:edit')

  const categories = useMemo(() => data.categories.filter((category) => category.companyId === company.id).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [data.categories, company.id])
  const categoryNames = useMemo(() => new Map(categories.map((category) => [category.id, category.name])), [categories])
  const products = useMemo(() => data.products.filter((product) => product.companyId === company.id), [data.products, company.id])
  const filtered = useMemo(() => filterProducts(products, filters), [products, filters])
  const activeCount = products.filter((product) => product.active).length
  const hasUncategorized = products.some((product) => product.categoryId === null)
  const hasFilters = filters.search !== '' || filters.categoryId !== 'todas' || filters.status !== 'todos'

  const openForm = (product: Product | null) => {
    setEditing(product)
    setFormOpen(true)
  }

  // Atalho vindo de outras telas: /produtos?novo=1 abre o formulário.
  useEffect(() => {
    if (route.params.get('novo') !== '1') return
    if (canEdit) openForm(null)
    navigate('/produtos', { replace: true })
  }, [route.params, canEdit])

  const toggle = async (product: Product, active: boolean) => {
    const result = await setProductActive(product.id, active)
    notify(result.ok ? { title: active ? `${product.name} disponível para venda` : `${product.name} indisponível`, tone: active ? 'success' : 'info' } : { title: 'Não foi possível alterar o produto', description: result.error, tone: 'error' })
  }

  const availability = (product: Product) => (
    <div className="flex items-center gap-2.5">
      <Switch checked={product.active} onChange={(checked) => toggle(product, checked)} disabled={!canEdit} label={`${product.active ? 'Tornar indisponível' : 'Tornar disponível'}: ${product.name}`} title={canEdit ? undefined : 'Seu perfil não pode alterar a disponibilidade'} />
      <span className={cn('text-[13px]', product.active ? 'text-stone-700' : 'text-stone-400')}>{product.active ? 'Disponível' : 'Indisponível'}</span>
    </div>
  )

  const categoryLabel = (product: Product) => (product.categoryId ? categoryNames.get(product.categoryId) ?? 'Sem categoria' : 'Sem categoria')

  return (
    <div className="animate-rise-in">
      <PageHeader
        title="Produtos"
        description={products.length ? `${pluralize(products.length, 'produto', 'produtos')} · ${activeCount} disponíveis para venda` : 'Cardápio usado em todas as unidades'}
        actions={canEdit ? <Button variant="primary" icon={Plus} onClick={() => openForm(null)}>Adicionar produto</Button> : <Badge className="py-1"><Lock size={12} aria-hidden /> Somente leitura para o seu perfil</Badge>}
      />

      <Card>
        {products.length > 0 ? (
          <div className="flex flex-col gap-2.5 border-b border-stone-100 p-4 sm:flex-row sm:p-5">
            <SearchInput label="Buscar produtos" value={filters.search} onChange={(search) => setFilters({ ...filters, search })} placeholder="Buscar pelo nome" className="sm:max-w-xs sm:flex-1" />
            <div className="grid grid-cols-2 gap-2.5 sm:flex">
              <Select aria-label="Categoria" value={filters.categoryId} onChange={(event) => setFilters({ ...filters, categoryId: event.target.value })} className="sm:w-44">
                <option value="todas">Todas as categorias</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
                {hasUncategorized ? <option value="sem">Sem categoria</option> : null}
              </Select>
              <Select aria-label="Disponibilidade" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value as ProductStatusFilter })} className="sm:w-40">
                <option value="todos">Todos</option>
                <option value="ativos">Disponíveis</option>
                <option value="inativos">Indisponíveis</option>
              </Select>
            </div>
          </div>
        ) : null}

        {filtered.length === 0 ? (
          products.length === 0 ? (
            <EmptyState icon={Package} title="Nenhum produto cadastrado" description="Adicione os itens do seu cardápio para poder registrar pedidos." action={canEdit ? <Button variant="primary" icon={Plus} onClick={() => openForm(null)}>Adicionar produto</Button> : undefined} />
          ) : (
            <EmptyState icon={SearchX} title="Nenhum produto encontrado" description="Ajuste a busca ou os filtros." action={hasFilters ? <Button onClick={() => setFilters(DEFAULT_FILTERS)}>Limpar filtros</Button> : undefined} />
          )
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <thead>
                  <tr>
                    <Th>Produto</Th>
                    <Th>Categoria</Th>
                    <Th align="right">Preço</Th>
                    <Th>Venda</Th>
                    <Th align="right"><span className="sr-only">Ações</span></Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((product) => (
                    <tr key={product.id} className="group/row transition-colors hover:bg-stone-50/70">
                      <Td className="max-w-[360px]">
                        <span className={cn('block truncate font-medium', product.active ? 'text-stone-900' : 'text-stone-400')}>{product.name}</span>
                        {product.description ? <span className="block truncate text-xs text-stone-500">{product.description}</span> : null}
                      </Td>
                      <Td className="text-[13px] text-stone-600">{categoryLabel(product)}</Td>
                      <Td align="right" className={cn('font-medium tabular-nums', product.active ? 'text-stone-900' : 'text-stone-400')}>{formatCurrency(product.price)}</Td>
                      <Td>{availability(product)}</Td>
                      <Td align="right" className="w-px">{canEdit ? <IconButton icon={Pencil} label={`Editar ${product.name}`} size="sm" onClick={() => openForm(product)} /> : null}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            <ul className="divide-y divide-stone-100 md:hidden">
              {filtered.map((product) => (
                <li key={product.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={cn('truncate font-medium', product.active ? 'text-stone-900' : 'text-stone-400')}>{product.name}</p>
                      <p className="mt-0.5 text-xs text-stone-500">{categoryLabel(product)}</p>
                    </div>
                    <p className={cn('shrink-0 font-semibold tabular-nums', product.active ? 'text-stone-900' : 'text-stone-400')}>{formatCurrency(product.price)}</p>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between">
                    {availability(product)}
                    {canEdit ? <Button size="sm" variant="ghost" icon={Pencil} onClick={() => openForm(product)}>Editar</Button> : null}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <ProductFormModal open={formOpen} product={editing} onClose={() => setFormOpen(false)} />
    </div>
  )
}
