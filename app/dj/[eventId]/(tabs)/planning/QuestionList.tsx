'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import type { Question } from '@/lib/domain/questionnaire'
import { QuestionEditor, TYPE_LABELS, type MomentOption } from './QuestionEditor'

type Props = {
  questions: Question[]
  moments: MomentOption[]
  expandedId: string | null
  onToggle: (id: string) => void
  onChange: (id: string, next: Question, save: boolean) => void
  onBlur: () => void
  onMove: (id: string, delta: -1 | 1) => void
  onDelete: (id: string) => void
}

function momentKeyOf(q: Question): string | null {
  if (q.type === 'moment_song') return q.momentKey
  if (q.type === 'people' && q.target.kind === 'moment') return q.target.momentKey
  return null
}

export function QuestionList({ questions, moments, expandedId, onToggle, onChange, onBlur, onMove, onDelete }: Props) {
  const keys = new Set(moments.map((m) => m.key))
  return (
    <ul aria-label="Questions" className="flex flex-col gap-2">
      {questions.map((q, i) => {
        const key = momentKeyOf(q)
        const expanded = expandedId === q.id
        return (
          <li key={q.id} className="flex flex-col gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className={q.type === 'section' ? 'text-sm font-semibold' : 'text-sm'}>{q.label || '(no label)'}</p>
                <p className="text-xs text-muted-foreground">
                  {TYPE_LABELS[q.type]}
                  {q.type !== 'section' && q.required ? ' · required' : ''}
                </p>
                {key !== null && !keys.has(key) && (
                  <p className="text-xs text-destructive">No matching moment in the run of show.</p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={expanded}
                aria-label={`Edit ${q.label}`}
                onClick={() => onToggle(q.id)}
              >
                {expanded ? 'Done' : 'Edit'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Move ${q.label} up`}
                disabled={i === 0}
                onClick={() => onMove(q.id, -1)}
              >
                Up
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Move ${q.label} down`}
                disabled={i === questions.length - 1}
                onClick={() => onMove(q.id, 1)}
              >
                Down
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Delete ${q.label}`}
                onClick={() => onDelete(q.id)}
              >
                Delete
              </Button>
            </div>
            {expanded && (
              <QuestionEditor
                question={q}
                moments={moments}
                onChange={(next, save) => onChange(q.id, next, save)}
                onBlur={onBlur}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}
