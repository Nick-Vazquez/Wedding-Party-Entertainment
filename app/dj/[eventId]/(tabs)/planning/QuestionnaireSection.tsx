'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmDestructive } from '@/components/patterns/ConfirmDestructive'
import { RowEditor, RowEditorLayout } from '@/components/patterns/RowEditor'
import { useUrlSelection } from '@/components/patterns/useUrlSelection'
import { arrayMove } from '@dnd-kit/sortable'
import type { Answers, Question } from '@/lib/domain/questionnaire'
import { useChangesRail } from './ChangesPanel'
import { QUESTION_PARAM } from './rowParams'
import { PlanLinkControls } from './PlanLinkControls'
import { QuestionEditor, TYPE_LABELS, type MomentOption } from './QuestionEditor'
import { QuestionList } from './QuestionList'
import type { TemplateOption } from './RunOfShowSection'

type Props = {
  eventId: string
  exists: boolean
  initialTitle: string
  initialIntro: string
  initialQuestions: Question[]
  // The couple's saved answers (not just the applied ones): rows show them (triage 01).
  answers: Answers
  templates: TemplateOption[]
  moments: MomentOption[]
  linkActive: boolean
  tokenCreatedAt: string | null
  locked: boolean
}

type Result = { ok: boolean; status: number; data: Record<string, unknown> | null }

async function send(method: string, url: string, body?: unknown): Promise<Result> {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) }
  } catch {
    return { ok: false, status: 0, data: null }
  }
}

const common = () => ({ id: crypto.randomUUID(), help: '', required: false })

function newQuestion(type: Question['type'], moments: MomentOption[]): Question {
  const momentKey = moments[0]?.key ?? 'first_dance'
  switch (type) {
    case 'section':
      return { ...common(), type, label: 'New section' }
    case 'short_text':
      return { ...common(), type, label: 'New question', target: 'none' }
    case 'long_text':
      return { ...common(), type, label: 'New question' }
    case 'single_choice':
    case 'multi_choice':
      return { ...common(), type, label: 'New question', options: ['Option 1', 'Option 2'], allowOther: false }
    case 'song_list':
      return { ...common(), type, label: 'New song list', target: 'none', max: null }
    case 'moment_song':
      return { ...common(), type, label: 'New moment song', momentKey, allowNote: false }
    case 'people':
      return { ...common(), type, label: 'New people list', target: { kind: 'couple' }, roleHint: '' }
  }
}

// Blank options would fail the server's strict validation; drop them from what is sent, not from what is shown.
function forSave(questions: Question[]): Question[] {
  return questions.map((q) =>
    q.type === 'single_choice' || q.type === 'multi_choice'
      ? { ...q, options: q.options.filter((o) => o.trim() !== '') }
      : q
  )
}

export function QuestionnaireSection(props: Props) {
  const { eventId, templates, moments } = props
  const [title, setTitle] = React.useState(props.initialTitle)
  const [intro, setIntro] = React.useState(props.initialIntro)
  const [questions, setQuestions] = React.useState(props.initialQuestions)
  // S7: the open question is URL state (?question=), replaced, never pushed.
  const [questionParam, setQuestionParam] = useUrlSelection(QUESTION_PARAM)
  const rail = useChangesRail()
  const [newType, setNewType] = React.useState<Question['type']>('short_text')
  const [panel, setPanel] = React.useState<'template' | 'save' | null>(null)
  const [confirmTemplate, setConfirmTemplate] = React.useState<string | null>(null)
  const [templateName, setTemplateName] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(0)
  const [saved, setSaved] = React.useState(false)
  const answered = (id: string) => Object.hasOwn(props.answers, id)
  const hasAnswers = Object.keys(props.answers).length > 0
  const titleBlank = title.trim() === ''

  // Latest values live in a ref so a queued save always sends the newest state, never a stale closure.
  const latest = React.useRef({ title, intro, questions })
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())
  // What the server last accepted, so a blur without a real change doesn't write.
  const lastSaved = React.useRef({ title: props.initialTitle, intro: props.initialIntro })
  const base = `/api/dj/${eventId}/questionnaire`

  // Every write (saves, template apply, save-as-template) runs through one chain, in call order.
  function enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = queue.current.then(fn)
    queue.current = run.catch(() => undefined)
    return run
  }

  function update(next: Partial<typeof latest.current>) {
    latest.current = { ...latest.current, ...next }
    if (next.title !== undefined) setTitle(next.title)
    if (next.intro !== undefined) setIntro(next.intro)
    if (next.questions !== undefined) setQuestions(next.questions)
  }

  // Each save sends the whole current state, so the last write is always the newest.
  // A blank title is never sent (it shows inline instead); the rest still saves.
  function save() {
    setPending((n) => n + 1)
    setSaved(false)
    void enqueue(async () => {
      const s = latest.current
      const titleOk = s.title.trim() !== ''
      const res = await send('PATCH', base, {
        ...(titleOk && { title: s.title }),
        intro: s.intro,
        questions: forSave(s.questions),
      })
      setError(res.ok ? null : res.status === 400 ? 'Not saved. Give every question some text.' : 'Could not save the change.')
      if (res.ok) {
        setSaved(true)
        lastSaved.current = { title: titleOk ? s.title : lastSaved.current.title, intro: s.intro }
      }
    }).finally(() => setPending((n) => n - 1))
  }

  function saveHeader() {
    const s = latest.current
    if (s.title === lastSaved.current.title && s.intro === lastSaved.current.intro) return
    save()
  }

  function changeQuestion(id: string, next: Question, saveNow: boolean) {
    update({ questions: latest.current.questions.map((q) => (q.id === id ? next : q)) })
    if (saveNow) save()
  }

  // Fields save on blur, so blurring first commits the one being typed in when the
  // editor switches rows or closes (Escape and swipe don't blur on their own).
  function openQuestion(id: string | null) {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    setQuestionParam(id)
  }

  function addQuestion() {
    const q = newQuestion(newType, moments)
    update({ questions: [...latest.current.questions, q] })
    openQuestion(q.id)
    save()
  }

  function move(id: string, delta: -1 | 1) {
    const list = [...latest.current.questions]
    const from = list.findIndex((q) => q.id === id)
    const to = from + delta
    if (from === -1 || to < 0 || to >= list.length) return
    ;[list[from], list[to]] = [list[to], list[from]]
    update({ questions: list })
    save()
  }

  function reorder(activeId: string, overId: string) {
    const list = latest.current.questions
    const from = list.findIndex((q) => q.id === activeId)
    const to = list.findIndex((q) => q.id === overId)
    if (from === -1 || to === -1) return
    update({ questions: arrayMove(list, from, to) })
    save()
  }

  function remove(id: string) {
    update({ questions: latest.current.questions.filter((q) => q.id !== id) })
    if (new URLSearchParams(window.location.search).get(QUESTION_PARAM) === id) setQuestionParam(null)
    save()
  }

  async function applyTemplate(template: string, replace: boolean) {
    setError(null)
    setNotice(null)
    setPanel(null)
    setPending((n) => n + 1)
    await enqueue(async () => {
      const res = await send('PUT', base, replace ? { template, replace: true } : { template })
      if (!res.ok) return setError('Could not apply the template.')
      setConfirmTemplate(null)
      const next = { title: res.data!.title as string, intro: res.data!.intro as string }
      lastSaved.current = next
      update({ ...next, questions: res.data!.questions as Question[] })
      setQuestionParam(null)
    }).finally(() => setPending((n) => n - 1))
  }

  function chooseTemplate(id: string) {
    if (latest.current.questions.length > 0) setConfirmTemplate(id)
    else void applyTemplate(id, false)
  }

  async function saveAsTemplate() {
    const name = templateName.trim()
    if (!name) return
    setError(null)
    await enqueue(async () => {
      const res = await send('POST', `${base}/template`, { name })
      if (!res.ok) return setError('Could not save the template.')
      setPanel(null)
      setTemplateName('')
      setNotice(`Saved template "${name}".`)
    })
  }

  const templateButtons = (
    <div className="flex flex-wrap gap-2">
      {templates.map((t) => (
        <Button key={t.id} type="button" variant="outline" size="sm" onClick={() => chooseTemplate(t.id)}>
          {t.name}
        </Button>
      ))}
    </div>
  )

  const selectedIndex = questionParam ? questions.findIndex((q) => q.id === questionParam) : -1
  const selected = selectedIndex === -1 ? undefined : questions[selectedIndex]
  // Keep the last question's content while the sheet or panel animates closed (D-23).
  const [shownId, setShownId] = React.useState<string | null>(selected?.id ?? null)
  if (selected && selected.id !== shownId) setShownId(selected.id)
  const shownIndex = questions.findIndex((q) => q.id === shownId)
  const shown = shownIndex === -1 ? undefined : questions[shownIndex]

  const editor = (
    <RowEditor
      open={selected !== undefined}
      onClose={() => openQuestion(null)}
      // Autosave: dirty means a save is still on its way (S7 beforeunload).
      dirty={pending > 0}
      title={shown?.label || '(no label)'}
      description={shown ? TYPE_LABELS[shown.type] : undefined}
      footer={
        shown && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Move ${shown.label} up`}
              disabled={shownIndex === 0}
              onClick={() => move(shown.id, -1)}
            >
              Up
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Move ${shown.label} down`}
              disabled={shownIndex === questions.length - 1}
              onClick={() => move(shown.id, 1)}
            >
              Down
            </Button>
            {/* S14: the couple's answer goes with the question. */}
            {answered(shown.id) ? (
              <ConfirmDestructive
                title={`Delete ${shown.label}?`}
                consequence="The couple has answered it. Their answer is removed too."
                confirmLabel="Delete question"
                onConfirm={() => remove(shown.id)}
                trigger={
                  <Button type="button" variant="destructive" size="sm" aria-label={`Delete ${shown.label}`}>
                    Delete
                  </Button>
                }
              />
            ) : (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                aria-label={`Delete ${shown.label}`}
                onClick={() => remove(shown.id)}
              >
                Delete
              </Button>
            )}
          </>
        )
      }
    >
      {shown && (
        <QuestionEditor
          key={shown.id}
          question={shown}
          moments={moments}
          onChange={(next, saveNow) => changeQuestion(shown.id, next, saveNow)}
          onBlur={save}
        />
      )}
    </RowEditor>
  )

  return (
    // The region wraps the docked editor and the rail too, so they read as part of the questionnaire.
    <div role="region" aria-label="Questionnaire">
    <RowEditorLayout editor={editor} editorOpen={selected !== undefined} aside={rail}>
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>Questionnaire</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <PlanLinkControls
          eventId={eventId}
          exists={props.exists || questions.length > 0}
          linkActive={props.linkActive}
          tokenCreatedAt={props.tokenCreatedAt}
          locked={props.locked}
        />

        <p className="min-h-5 text-xs text-muted-foreground" aria-live="polite">
          {pending > 0 ? 'Saving…' : saved ? 'All changes saved' : ''}
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}

        {confirmTemplate && (
          <div role="alert" className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
            <span>Replace the questionnaire?</span>
            {hasAnswers && (
              <span className="text-destructive">
                All of the couple&apos;s current answers will be removed.
              </span>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="destructive" size="sm" onClick={() => void applyTemplate(confirmTemplate, true)}>
                Replace
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirmTemplate(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {questions.length === 0 && (
          <section aria-label="Start a questionnaire" className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">Start from a template</h3>
            {templateButtons}
          </section>
        )}

        <Label className="flex flex-col items-start gap-1">
          Title
          <Input
            value={title}
            maxLength={120}
            aria-invalid={titleBlank}
            onChange={(e) => update({ title: e.target.value })}
            onBlur={saveHeader}
          />
          {titleBlank && <span className="text-xs text-destructive">A title is required.</span>}
        </Label>
        <Label className="flex flex-col items-start gap-1">
          Intro
          <textarea
            value={intro}
            maxLength={2000}
            rows={3}
            className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm"
            onChange={(e) => update({ intro: e.target.value })}
            onBlur={saveHeader}
          />
        </Label>

        <QuestionList
          questions={questions}
          answers={props.answers}
          moments={moments}
          selectedId={selected?.id ?? null}
          onOpen={openQuestion}
          onReorder={reorder}
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Question type"
            className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
            value={newType}
            onChange={(e) => setNewType(e.target.value as Question['type'])}
          >
            {(Object.keys(TYPE_LABELS) as Question['type'][]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <Button type="button" variant="outline" size="sm" disabled={questions.length >= 100} onClick={addQuestion}>
            Add question
          </Button>
          {questions.length > 0 && (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => setPanel(panel === 'template' ? null : 'template')}>
                Apply template
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setPanel(panel === 'save' ? null : 'save')}>
                Save as template
              </Button>
            </>
          )}
        </div>
        {panel === 'template' && templateButtons}
        {panel === 'save' && (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void saveAsTemplate()
            }}
          >
            <Input
              value={templateName}
              maxLength={80}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="Template name"
              aria-label="Template name"
              className="max-w-64"
            />
            <Button type="submit" size="sm" disabled={templateName.trim() === ''}>
              Save template
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
    </RowEditorLayout>
    </div>
  )
}
