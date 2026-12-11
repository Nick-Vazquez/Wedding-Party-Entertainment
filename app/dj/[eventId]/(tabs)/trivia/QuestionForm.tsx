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
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ConfirmDestructive } from '@/components/patterns/ConfirmDestructive'
import { cn } from '@/lib/utils'
import { validateQuestionDraft } from '@/lib/domain/questionValidation'

export type QuestionDraft = {
  text: string
  choices: string[]
  correctChoiceIndex: number | null
}

export type QuestionFormProps = {
  draft: QuestionDraft
  onChange: (draft: QuestionDraft) => void
  onSave: () => void
  onDelete?: () => void
  saveDisabled: boolean
  saveLabel: string
  /**
   * I3: with autosave on, this button could never become enabled — a dead
   * control on the primary create path. The editor hides it entirely instead,
   * mirroring how the top bar's own Save button is rendered only when autosave
   * is off. Delete stays visible either way.
   */
  hideSave?: boolean
}

function ChoiceRow({
  id,
  index,
  value,
  isCorrect,
  canRemove,
  onTextChange,
  onSelectCorrect,
  onRemove,
}: {
  id: string
  index: number
  value: string
  isCorrect: boolean
  canRemove: boolean
  onTextChange: (value: string) => void
  onSelectCorrect: () => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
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
        aria-label={`Reorder choice ${index + 1}`}
        className="cursor-grab touch-none px-1 text-muted-foreground"
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <input
        type="radio"
        name="correctChoiceIndex"
        aria-label={`Mark choice ${index + 1} correct`}
        checked={isCorrect}
        onChange={onSelectCorrect}
        className="size-4 shrink-0"
      />
      <Input
        value={value}
        placeholder={`Choice ${index + 1}`}
        onChange={(e) => onTextChange(e.target.value)}
        className="flex-1"
      />
      <Button
        type="button"
        variant="destructive"
        size="icon-sm"
        aria-label={`Remove choice ${index + 1}`}
        disabled={!canRemove}
        onClick={onRemove}
      >
        ✕
      </Button>
    </div>
  )
}

export function QuestionForm({
  draft,
  onChange,
  onSave,
  onDelete,
  saveDisabled,
  saveLabel,
  hideSave = false,
}: QuestionFormProps) {
  const error = validateQuestionDraft(draft)

  const dndId = React.useId()
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  // Stable ids for dnd-kit's SortableContext, decoupled from choice text/index.
  const idsRef = React.useRef<string[]>([])
  if (idsRef.current.length !== draft.choices.length) {
    const next = draft.choices.map((_, i) => idsRef.current[i] ?? `choice-${i}-${Math.random().toString(36).slice(2)}`)
    idsRef.current = next
  }
  const ids = idsRef.current

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const oldIndex = ids.indexOf(String(active.id))
    const newIndex = ids.indexOf(String(over.id))
    if (oldIndex === -1 || newIndex === -1) return

    const newChoices = arrayMove(draft.choices, oldIndex, newIndex)
    idsRef.current = arrayMove(ids, oldIndex, newIndex)

    // Recompute correctChoiceIndex by applying the same index permutation that
    // arrayMove used, so it keeps pointing at the same choice (not the same slot).
    let newCorrectChoiceIndex = draft.correctChoiceIndex
    if (draft.correctChoiceIndex !== null) {
      const indices = draft.choices.map((_, i) => i)
      const movedIndices = arrayMove(indices, oldIndex, newIndex)
      newCorrectChoiceIndex = movedIndices.indexOf(draft.correctChoiceIndex)
    }

    onChange({
      ...draft,
      choices: newChoices,
      correctChoiceIndex: newCorrectChoiceIndex,
    })
  }

  function handleChoiceTextChange(index: number, value: string) {
    const newChoices = [...draft.choices]
    newChoices[index] = value
    onChange({ ...draft, choices: newChoices })
  }

  function handleSelectCorrect(index: number) {
    onChange({ ...draft, correctChoiceIndex: index })
  }

  function handleRemoveChoice(index: number) {
    const newChoices = draft.choices.filter((_, i) => i !== index)
    idsRef.current = idsRef.current.filter((_, i) => i !== index)

    let newCorrectChoiceIndex = draft.correctChoiceIndex
    if (newCorrectChoiceIndex !== null) {
      if (index === newCorrectChoiceIndex) {
        newCorrectChoiceIndex = null
      } else if (index < newCorrectChoiceIndex) {
        newCorrectChoiceIndex = newCorrectChoiceIndex - 1
      }
    }

    onChange({
      ...draft,
      choices: newChoices,
      correctChoiceIndex: newCorrectChoiceIndex,
    })
  }

  function handleAddChoice() {
    idsRef.current = [...idsRef.current, `choice-${idsRef.current.length}-${Math.random().toString(36).slice(2)}`]
    onChange({ ...draft, choices: [...draft.choices, ''] })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="question-text">Question</Label>
        <Input
          id="question-text"
          value={draft.text}
          onChange={(e) => onChange({ ...draft, text: e.target.value })}
          placeholder="Question text"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Choices</Label>
        <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-2">
              {draft.choices.map((choice, index) => (
                <ChoiceRow
                  key={ids[index]}
                  id={ids[index]}
                  index={index}
                  value={choice}
                  isCorrect={draft.correctChoiceIndex === index}
                  canRemove={draft.choices.length > 1}
                  onTextChange={(value) => handleChoiceTextChange(index, value)}
                  onSelectCorrect={() => handleSelectCorrect(index)}
                  onRemove={() => handleRemoveChoice(index)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
        <Button type="button" variant="outline" size="sm" onClick={handleAddChoice} className="self-start">
          + choice
        </Button>
      </div>

      {error !== null && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className={cn('flex items-center gap-2')}>
        {!hideSave && (
          <Button type="button" onClick={onSave} disabled={saveDisabled || error !== null}>
            {saveLabel}
          </Button>
        )}
        {onDelete && (
          <ConfirmDestructive
            title="Delete question?"
            consequence={
              <>
                <p className="font-medium text-foreground">{draft.text || 'Untitled question'}</p>
                <p className="mt-1">Any answers tables gave to it are deleted too, and it stops counting toward scores.</p>
              </>
            }
            confirmLabel="Delete question"
            pendingLabel="Deleting…"
            trigger={
              <Button type="button" variant="destructive">
                Delete
              </Button>
            }
            onConfirm={onDelete}
          />
        )}
      </div>
    </div>
  )
}
