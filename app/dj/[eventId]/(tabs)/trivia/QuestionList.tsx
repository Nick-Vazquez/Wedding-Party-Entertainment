'use client'

import * as React from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogPortal,
  AlertDialogBackdrop,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogClose,
} from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'

export type QuestionSummary = {
  id: string
  text: string
}

export type QuestionListProps = {
  questions: QuestionSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  onReorder: (orderedIds: string[]) => void
  onDelete: (id: string) => void
  onNew: () => void
}

function QuestionRow({
  question,
  isSelected,
  onSelect,
  onDelete,
}: {
  question: QuestionSummary
  isSelected: boolean
  onSelect: () => void
  onDelete: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: question.id,
  })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Reorder question"
        className="cursor-grab touch-none px-1 text-muted-foreground"
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={onSelect}
        className={cn(
          'flex-1 truncate rounded-lg border border-transparent px-2.5 py-1.5 text-left text-sm transition-colors',
          isSelected
            ? 'bg-primary text-primary-foreground'
            : 'hover:bg-muted hover:text-foreground'
        )}
      >
        {question.text || 'Untitled question'}
      </button>
      <AlertDialog>
        <AlertDialogTrigger
          render={
            <Button type="button" variant="destructive" size="icon-sm" aria-label="Delete question">
              ✕
            </Button>
          }
        />
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup>
            <AlertDialogTitle>Delete question?</AlertDialogTitle>
            <AlertDialogDescription>{question.text || 'Untitled question'}</AlertDialogDescription>
            <div className="mt-4 flex justify-end gap-2">
              <AlertDialogClose render={<Button type="button" variant="outline">Cancel</Button>} />
              <AlertDialogClose
                render={
                  <Button type="button" variant="destructive" onClick={onDelete}>
                    Delete
                  </Button>
                }
              />
            </div>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </div>
  )
}

export function QuestionList({ questions, selectedId, onSelect, onReorder, onDelete, onNew }: QuestionListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const ids = questions.map((q) => q.id)

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const oldIndex = ids.indexOf(String(active.id))
    const newIndex = ids.indexOf(String(over.id))
    if (oldIndex === -1 || newIndex === -1) return

    onReorder(arrayMove(questions, oldIndex, newIndex).map((q) => q.id))
  }

  return (
    <div className="flex flex-col gap-2">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-1">
            {questions.map((question) => (
              <QuestionRow
                key={question.id}
                question={question}
                isSelected={question.id === selectedId}
                onSelect={() => onSelect(question.id)}
                onDelete={() => onDelete(question.id)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <Button type="button" variant="outline" size="sm" onClick={onNew} className="self-start">
        + New question
      </Button>
    </div>
  )
}
