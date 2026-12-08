'use client'

import * as React from 'react'
import { ChevronRight, GripVertical, Pin, TriangleAlert } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { HIGHLIGHT_CLASS, useTargetHighlight } from '@/components/patterns/TargetHighlight'
import { targetKey } from '@/lib/domain/planningTargets'
import { formatPlannedMinutes, type Conflict, type RunOfShowItem } from '@/lib/domain/runOfShow'
import { cn } from '@/lib/utils'

const CONFLICT_LABEL: Record<Conflict['kind'], string> = {
  out_of_order: 'Earlier than the item before it',
  overlaps_pinned: 'Runs into a pinned item',
  past_hard_stop: 'Runs past the hard stop',
  out_of_range: 'Shift hit the edge of the day',
}

type Props = {
  item: RunOfShowItem
  conflicts: Conflict['kind'][]
  selected: boolean
  onOpen: () => void
}

// S4: read-only; the editor opens in the RowEditor. Reordering stays on the list.
export function RunOfShowRow({ item, conflicts, selected, onOpen }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id })
  const highlight = useTargetHighlight<HTMLLIElement>(targetKey.item(item.id))
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <li
      ref={(el) => {
        setNodeRef(el)
        highlight.attach(el)
      }}
      style={style}
      {...highlight.targetProps}
      className={cn('rounded-lg border', selected && 'border-primary bg-muted/50', highlight.highlighted && HIGHLIGHT_CLASS)}
    >
      <div className="flex items-center gap-2 px-2 py-1.5">
        <button
          type="button"
          aria-label={`Reorder ${item.title}`}
          className="cursor-grab touch-none px-1 text-muted-foreground"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          aria-expanded={selected}
          aria-label={`Edit ${item.title}`}
          onClick={onOpen}
          className="flex min-h-9 min-w-0 flex-1 items-center gap-3 text-left text-sm"
        >
          <span className="w-20 shrink-0 tabular-nums text-muted-foreground">{formatPlannedMinutes(item.plannedMinutes)}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
          {item.song && (
            <span className="hidden min-w-0 max-w-48 truncate text-muted-foreground sm:inline">
              {item.song.title}
            </span>
          )}
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
        {item.pinned && (
          <Pin role="img" aria-label="Pinned time" className="size-4 text-muted-foreground" />
        )}
        {conflicts.map((kind) => (
          <span
            key={kind}
            role="img"
            aria-label={CONFLICT_LABEL[kind]}
            title={CONFLICT_LABEL[kind]}
            className="rounded border border-destructive px-1.5 text-xs text-destructive"
          >
            <TriangleAlert className="mr-1 inline size-3" aria-hidden />
            {CONFLICT_LABEL[kind]}
          </span>
        ))}
      </div>
    </li>
  )
}
