'use client'

import * as React from 'react'
import { ChevronRight, GripVertical } from 'lucide-react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { HIGHLIGHT_CLASS, useTargetHighlight } from '@/components/patterns/TargetHighlight'
import { edgeCrossingCollision } from '@/lib/dnd/edgeCrossingCollision'
import { formatAnswer } from '@/lib/domain/answerFormat'
import { targetKey } from '@/lib/domain/planningTargets'
import type { Answers, Question } from '@/lib/domain/questionnaire'
import { cn } from '@/lib/utils'
import { TYPE_LABELS, type MomentOption } from './QuestionEditor'

type Props = {
  questions: Question[]
  answers: Answers
  moments: MomentOption[]
  selectedId: string | null
  onOpen: (id: string) => void
  onReorder: (activeId: string, overId: string) => void
}

function momentKeyOf(q: Question): string | null {
  if (q.type === 'moment_song') return q.momentKey
  if (q.type === 'people' && q.target.kind === 'moment') return q.target.momentKey
  return null
}

// Triage 01: the couple's saved answer, so it stays visible after the DJ applies it.
// Required questions without one say so; optional ones stay quiet.
function AnswerLine({ question, answers }: { question: Question; answers: Answers }) {
  if (question.type === 'section') return null
  const text = Object.hasOwn(answers, question.id) ? formatAnswer(answers[question.id]) : ''
  if (text) {
    return (
      <p data-testid="question-answer" className="line-clamp-2 text-xs break-words text-muted-foreground">
        {text}
      </p>
    )
  }
  if (!question.required) return null
  return <p className="text-xs text-muted-foreground italic">No answer yet</p>
}

function QuestionRow({
  question: q,
  answers,
  selected,
  missingMoment,
  onOpen,
}: {
  question: Question
  answers: Answers
  selected: boolean
  missingMoment: boolean
  onOpen: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: q.id })
  const highlight = useTargetHighlight<HTMLLIElement>(targetKey.question(q.id))
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : undefined,
  }
  return (
    <li
      ref={(el) => {
        setNodeRef(el)
        highlight.attach(el)
      }}
      style={style}
      {...highlight.targetProps}
      className={cn(
        'flex items-start gap-2 rounded-lg border p-3',
        selected && 'border-primary bg-muted/50',
        highlight.highlighted && HIGHLIGHT_CLASS
      )}
    >
      <button
        type="button"
        aria-label={`Reorder ${q.label}`}
        className="cursor-grab touch-none px-1 pt-0.5 text-muted-foreground"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      {/* S4: read-only; the editor opens in the RowEditor. */}
      <button
        type="button"
        aria-expanded={selected}
        aria-label={`Edit ${q.label}`}
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-start gap-2 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={q.type === 'section' ? 'text-sm font-semibold' : 'text-sm'}>{q.label || '(no label)'}</span>
          <span className="text-xs text-muted-foreground">
            {TYPE_LABELS[q.type]}
            {q.type !== 'section' && q.required ? ' · required' : ''}
          </span>
          {missingMoment && <span className="text-xs text-destructive">No matching moment in the run of show.</span>}
          <AnswerLine question={q} answers={answers} />
        </span>
        <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </li>
  )
}

export function QuestionList({ questions, answers, moments, selectedId, onOpen, onReorder }: Props) {
  const keys = new Set(moments.map((m) => m.key))
  const dndId = React.useId()
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const ids = questions.map((q) => q.id)
  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) onReorder(String(active.id), String(over.id))
  }

  return (
    <DndContext id={dndId} sensors={sensors} collisionDetection={edgeCrossingCollision} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul aria-label="Questions" className="flex flex-col gap-2">
          {questions.map((q) => {
            const key = momentKeyOf(q)
            return (
              <QuestionRow
                key={q.id}
                question={q}
                answers={answers}
                selected={selectedId === q.id}
                missingMoment={key !== null && !keys.has(key)}
                onOpen={() => onOpen(q.id)}
              />
            )
          })}
        </ul>
      </SortableContext>
    </DndContext>
  )
}
