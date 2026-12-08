import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import type { Table } from './types'

export function TableSelect({
  tables,
  className,
  ...props
}: { tables: Table[] } & Omit<ComponentProps<'select'>, 'children'>) {
  return (
    <select
      name="tableId"
      aria-label="Table"
      className={cn('h-11 min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-sm lg:h-8', className)}
      {...props}
    >
      <option value="">Unassigned</option>
      {tables.map((t) => (
        <option key={t.id} value={t.id}>
          {t.label}
        </option>
      ))}
    </select>
  )
}
