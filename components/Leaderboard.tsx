import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'

export function Leaderboard({
  rows,
  size = 'default',
}: {
  rows: { tableId: string; label: string; correctCount: number; rank: number }[]
  size?: 'default' | 'display'
}) {
  const isDisplay = size === 'display'

  return (
    <Table>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.tableId}>
            <TableCell className={isDisplay ? 'p-3' : undefined}>
              <Badge
                variant="secondary"
                className={isDisplay ? 'h-9 min-w-9 rounded-full px-2 text-base' : undefined}
              >
                #{row.rank}
              </Badge>
            </TableCell>
            <TableCell className={isDisplay ? 'p-3 text-2xl font-medium' : 'font-medium'}>
              {row.label}
            </TableCell>
            <TableCell className={isDisplay ? 'p-3 text-right text-2xl font-medium' : 'text-right'}>
              {row.correctCount} correct
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
