import { Banknote, ClipboardList, House, Package, ReceiptText, Settings, Warehouse, type LucideIcon } from 'lucide-react'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
}

/** Navegação principal do MVP operacional. */
export const NAV_ITEMS: NavItem[] = [
  { path: '/inicio', label: 'Início', icon: House },
  { path: '/pedidos', label: 'Pedidos', icon: ReceiptText },
  { path: '/comandas', label: 'Comandas', icon: ClipboardList },
  { path: '/produtos', label: 'Produtos', icon: Package },
  { path: '/estoque', label: 'Estoque', icon: Warehouse },
  { path: '/caixa', label: 'Caixa', icon: Banknote },
  { path: '/configuracoes', label: 'Configurações', icon: Settings },
]
