'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Question } from '@/lib/domain/questionnaire'

export type MomentOption = { key: string; title: string }

export const TYPE_LABELS: Record<Question['type'], string> = {
  section: 'Section heading',
  short_text: 'Short answer',
  long_text: 'Long answer',
  single_choice: 'Single choice',
  multi_choice: 'Multiple choice',
  song_list: 'Song list',
  moment_song: 'Moment song',
  people: 'People',
}

const SELECT_CLASS = 'h-8 rounded-lg border border-input bg-background px-2 text-sm'

type Props = {
  question: Question
  moments: MomentOption[]
  // save: persist now (discrete controls) rather than on blur (typing).
  onChange: (next: Question, save: boolean) => void
  onBlur: () => void
}

export function QuestionEditor({ question, moments, onChange, onBlur }: Props) {
  const q = question
  const set = (patch: Record<string, unknown>, save = false) => onChange({ ...q, ...patch } as Question, save)

  // The current key stays selectable even when the run of show no longer has it.
  const momentChoices = (current: string) =>
    moments.some((m) => m.key === current) ? moments : [...moments, { key: current, title: `${current} (not in run of show)` }]

  const momentPicker = (current: string, onPick: (key: string) => void) => (
    <Label className="flex flex-col items-start gap-1">
      Moment
      <select className={SELECT_CLASS} value={current} onChange={(e) => onPick(e.target.value)}>
        {momentChoices(current).map((m) => (
          <option key={m.key} value={m.key}>
            {m.title}
          </option>
        ))}
      </select>
    </Label>
  )

  return (
    <div className="flex flex-col gap-3 border-t pt-3">
      <Label className="flex flex-col items-start gap-1">
        Label
        <Input value={q.label} maxLength={200} onChange={(e) => set({ label: e.target.value })} onBlur={onBlur} />
      </Label>
      {q.type !== 'section' && (
        <Label className="flex flex-col items-start gap-1">
          Help text
          <Input value={q.help} maxLength={500} onChange={(e) => set({ help: e.target.value })} onBlur={onBlur} />
        </Label>
      )}
      {q.type === 'section' && (
        <Label className="flex flex-col items-start gap-1">
          Description
          <Input value={q.help} maxLength={500} onChange={(e) => set({ help: e.target.value })} onBlur={onBlur} />
        </Label>
      )}
      {q.type !== 'section' && (
        <Label>
          <input
            type="checkbox"
            className="size-4"
            checked={q.required}
            onChange={(e) => set({ required: e.target.checked }, true)}
          />
          Required
        </Label>
      )}

      {(q.type === 'single_choice' || q.type === 'multi_choice') && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium">Options</legend>
          {q.options.map((option, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                aria-label={`Option ${i + 1}`}
                value={option}
                maxLength={100}
                className="max-w-72"
                onChange={(e) => set({ options: q.options.map((o, j) => (j === i ? e.target.value : o)) })}
                onBlur={onBlur}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Remove option ${i + 1}`}
                onClick={() => set({ options: q.options.filter((_, j) => j !== i) }, true)}
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            disabled={q.options.length >= 20}
            onClick={() => set({ options: [...q.options, `Option ${q.options.length + 1}`] }, true)}
          >
            Add option
          </Button>
          <Label>
            <input
              type="checkbox"
              className="size-4"
              checked={q.allowOther}
              onChange={(e) => set({ allowOther: e.target.checked }, true)}
            />
            Allow an &quot;Other&quot; answer
          </Label>
        </fieldset>
      )}

      {q.type === 'short_text' && (
        <Label className="flex flex-col items-start gap-1">
          Use the answer for
          <select
            className={SELECT_CLASS}
            value={q.target}
            onChange={(e) => set({ target: e.target.value }, true)}
          >
            <option value="none">Nothing (just a note)</option>
            <option value="couple_introduction">How the couple is introduced</option>
            <option value="contact_name">Contact name</option>
            <option value="contact_phone">Contact phone number</option>
          </select>
        </Label>
      )}

      {q.type === 'song_list' && (
        <div className="flex flex-wrap gap-3">
          <Label className="flex flex-col items-start gap-1">
            Send songs to
            <select className={SELECT_CLASS} value={q.target} onChange={(e) => set({ target: e.target.value }, true)}>
              <option value="none">Nowhere (just a note)</option>
              <option value="must_play">Must play</option>
              <option value="do_not_play">Do not play</option>
            </select>
          </Label>
          <Label className="flex flex-col items-start gap-1">
            Max songs
            <Input
              type="number"
              min={1}
              max={100}
              className="w-24"
              value={q.max ?? ''}
              onChange={(e) => {
                const n = Math.round(Number(e.target.value))
                set({ max: e.target.value === '' || !Number.isFinite(n) ? null : Math.min(100, Math.max(1, n)) })
              }}
              onBlur={onBlur}
            />
          </Label>
        </div>
      )}

      {q.type === 'moment_song' && (
        <>
          {momentPicker(q.momentKey, (momentKey) => set({ momentKey }, true))}
          <Label>
            <input
              type="checkbox"
              className="size-4"
              checked={q.allowNote}
              onChange={(e) => set({ allowNote: e.target.checked }, true)}
            />
            Let them add a note
          </Label>
        </>
      )}

      {q.type === 'people' && (
        <div className="flex flex-wrap gap-3">
          <Label className="flex flex-col items-start gap-1">
            List people for
            <select
              className={SELECT_CLASS}
              value={q.target.kind === 'couple' ? 'couple' : 'moment'}
              onChange={(e) =>
                set(
                  {
                    target:
                      e.target.value === 'couple'
                        ? { kind: 'couple' }
                        : { kind: 'moment', momentKey: moments[0]?.key ?? 'grand_entrance' },
                  },
                  true
                )
              }
            >
              <option value="couple">The couple</option>
              <option value="moment">A moment</option>
            </select>
          </Label>
          {q.target.kind === 'moment' &&
            momentPicker(q.target.momentKey, (momentKey) => set({ target: { kind: 'moment', momentKey } }, true))}
          {q.target.kind === 'moment' && (
            <Label className="flex flex-col items-start gap-1">
              Role hint
              <Input
                value={q.roleHint}
                maxLength={100}
                placeholder="e.g. maid of honor"
                onChange={(e) => set({ roleHint: e.target.value })}
                onBlur={onBlur}
              />
            </Label>
          )}
        </div>
      )}
    </div>
  )
}
