'use client'

import * as React from 'react'
import { GripVertical, Pin, TriangleAlert } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { formatPlannedMinutes, type Conflict, type RunOfShowItem } from '@/lib/domain/runOfShow'
import type { TemplateItem } from '@/lib/domain/runOfShowTemplates'
import { RunOfShowItemEditor, type ItemPatch } from './RunOfShowItemEditor'

const CONFLICT_LABEL: Record<Conflict['kind'], string> = {
  out_of_order: 'Earlier than the item before it',
  overlaps_pinned: 'Runs into a pinned item',
  past_hard_stop: 'Runs past the hard stop',
  out_of_range: 'Shift hit the edge of the day',
}

type Props = {
  item: RunOfShowItem
  conflicts: Conflict['kind'][]
  expanded: boolean
  after: number | null
  onToggle: () => void
  moments: TemplateItem[]
  onAddBelow: (moment: TemplateItem | null) => void
  onPatch: (patch: ItemPatch) => Promise<boolean>
  onShift: (deltaMinutes: number) => Promise<void>
  onDuplicate: () => void
  onDelete: () => void
}

export function RunOfShowRow({ item, conflicts, expanded, after, onToggle, moments, onAddBelow, onPatch, onShift, onDuplicate, onDelete }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id })
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <li ref={setNodeRef} style={style} className="rounded-lg border">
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
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Edit'} ${item.title}`}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-3 text-left text-sm"
        >
          <span className="w-20 shrink-0 tabular-nums text-muted-foreground">{formatPlannedMinutes(item.plannedMinutes)}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
          {item.song && (
            <span className="hidden min-w-0 max-w-48 truncate text-muted-foreground sm:inline">
              {item.song.title}
            </span>
          )}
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
      {expanded && (
        <RunOfShowItemEditor
          item={item}
          after={after}
          onPatch={onPatch}
          onShift={onShift}
          moments={moments}
          onAddBelow={onAddBelow}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      )}
    </li>
  )
}
