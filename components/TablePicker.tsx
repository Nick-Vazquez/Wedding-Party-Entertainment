import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export function TablePicker({
  tables,
  onPick,
}: {
  tables: { id: string; label: string }[]
  onPick: (id: string) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {tables.map((table) => (
        <Card key={table.id} className="flex p-0">
          <Button
            variant="ghost"
            onClick={() => onPick(table.id)}
            className="w-full justify-center"
          >
            {table.label}
          </Button>
        </Card>
      ))}
    </div>
  )
}
