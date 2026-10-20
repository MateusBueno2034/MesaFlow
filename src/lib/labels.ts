import type { OrderChannel, OrderStatus, PaymentMethod, Role } from '@/types'

export const STATUS_LABELS: Record<OrderStatus, string> = {
  novo: 'Novo',
  preparando: 'Em preparo',
  pronto: 'Pronto',
  entregue: 'Concluído',
  cancelado: 'Cancelado',
}

export const CHANNEL_LABELS: Record<OrderChannel, string> = {
  balcao: 'Balcão',
  retirada: 'Retirada',
  mesa: 'Mesa',
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  credito: 'Cartão de crédito',
  debito: 'Cartão de débito',
  dinheiro: 'Dinheiro',
}

export const ROLE_LABELS: Record<Role, string> = {
  proprietario: 'Responsável',
  gerente: 'Gerente',
  atendente: 'Atendente',
}
