import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'
import { IconButton } from './Button'

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full border-separate border-spacing-0 text-sm">{children}</table>
    </div>
  )
}

interface ThProps extends ThHTMLAttributes<HTMLTableCellElement> {
  align?: 'left' | 'right' | 'center'
}

export function Th({ align = 'left', className, children, ...props }: ThProps) {
  return (
    <th
      scope="col"
      className={cn(
        'sticky top-0 whitespace-nowrap border-b border-stone-200 bg-stone-50/80 px-4 py-2.5 text-xs font-medium text-stone-500 first:pl-5 last:pr-5',
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left',
        className,
      )}
      {...props}
    >
      {children}
    </th>
  )
}

interface TdProps extends TdHTMLAttributes<HTMLTableCellElement> {
  align?: 'left' | 'right' | 'center'
}

export function Td({ align = 'left', className, children, ...props }: TdProps) {
  return (
    <td
      className={cn(
        'border-b border-stone-100 px-4 py-3 align-middle first:pl-5 last:pr-5 group-last/row:border-b-0',
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left',
        className,
      )}
      {...props}
    >
      {children}
    </td>
  )
}

interface PaginationProps {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  itemLabel: string
}

export function Pagination({ page, pageSize, total, onPageChange, itemLabel }: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return (
    <div className="flex items-center justify-between gap-3 border-t border-stone-100 px-4 py-2.5 sm:px-5">
      <p className="text-[13px] text-stone-500">
        <span className="tabular-nums">{formatNumber(from)}–{formatNumber(to)}</span> de <span className="tabular-nums">{formatNumber(total)}</span> {itemLabel}
      </p>
      <div className="flex items-center gap-1">
        <span className="mr-2 hidden text-[13px] tabular-nums text-stone-500 sm:inline">Página {page} de {pageCount}</span>
        <IconButton icon={ChevronLeft} label="Página anterior" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)} />
        <IconButton icon={ChevronRight} label="Próxima página" size="sm" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)} />
      </div>
    </div>
  )
}
