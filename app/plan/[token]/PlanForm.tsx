'use client'

import * as React from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DjFooter } from '@/components/DjFooter'
import type { PlanPage } from '@/lib/domain/planPage'
import { missingRequired, type Answer, type Answers, type Question } from '@/lib/domain/questionnaire'
import type { AnnouncedPerson } from '@/lib/domain/runOfShow'
import type { SongRef } from '@/lib/domain/songRef'
import { ChoiceInput } from './inputs/ChoiceInput'
import { MomentSongInput, type MomentSongAnswer } from './inputs/MomentSongInput'
import { PeopleInput } from './inputs/PeopleInput'
import { SongListInput } from './inputs/SongListInput'
import { TextInput } from './inputs/TextInput'

const DEBOUNCE_MS = 800
const RETRY_MS = 3000
const KEEPALIVE_MAX_BYTES = 60 * 1024
const INACTIVE_COPY = "This link isn't active. Ask your DJ for a new one."
const LOCKED_COPY = 'Your DJ has finalized the plan.'

export function InactiveLink() {
  return (
    <main className="mx-auto w-full flex min-h-dvh max-w-lg flex-col justify-center p-4">
      <p className="text-center text-muted-foreground">{INACTIVE_COPY}</p>
    </main>
  )
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'
type SendState = 'idle' | 'sending' | 'sent' | 'error'

const subscribeNothing = () => () => {}

async function readStatus(res: Response | null): Promise<unknown> {
  if (!res) return null
  const body = (await res.json().catch(() => null)) as { status?: unknown } | null
  return body?.status
}

export function PlanForm({ token, initial }: { token: string; initial: PlanPage }) {
  const api = `/api/plan/${encodeURIComponent(token)}`
  const [plan, setPlan] = React.useState(initial)
  const [answers, setAnswers] = React.useState<Answers>(initial.answers)
  const [locked, setLocked] = React.useState(initial.locked)
  const [inactive, setInactive] = React.useState(false)
  const [saveState, setSaveState] = React.useState<SaveState>('idle')
  const [sendState, setSendState] = React.useState<SendState>(initial.submitted ? 'sent' : 'idle')
  const [missing, setMissing] = React.useState<string[]>([])
  // Bumped when the server's answers replace ours, to remount inputs that keep local state.
  const [revision, setRevision] = React.useState(0)
  // Before hydration, typed text and taps would be silently lost, so the form starts disabled.
  const hydrated = React.useSyncExternalStore(subscribeNothing, () => true, () => false)

  // Autosave: one request in flight, always sending the newest answers.
  const answersRef = React.useRef(initial.answers)
  const version = React.useRef(0)
  const savedVersion = React.useRef(0)
  const inFlight = React.useRef<Promise<boolean> | null>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const retried = React.useRef(false)
  const questionsRef = React.useRef(initial.questions)
  const mounted = React.useRef(false)
  // Set when the post-lock reload failed; retried on the next visible/online event.
  const needsReload = React.useRef(false)

  const clearTimers = React.useCallback(() => {
    for (const t of [timer, retryTimer]) {
      if (t.current) clearTimeout(t.current)
      t.current = null
    }
  }, [])
  // Treats edits up to `upTo` as settled, so a rejected edit isn't re-sent and doesn't
  // block reloads.
  const markClean = React.useCallback((upTo: number) => {
    savedVersion.current = Math.max(savedVersion.current, upTo)
  }, [])
  const hasLocalEdits = () =>
    timer.current !== null || inFlight.current !== null || savedVersion.current < version.current

  // Replaces local state with the server's, unless the couple edits during the fetch.
  // false when the server couldn't be reached.
  const reloadFromServer = React.useCallback(async (): Promise<boolean> => {
    const v = version.current
    const res = await fetch(api, { cache: 'no-store' }).catch(() => null)
    const body = res ? ((await res.json().catch(() => null)) as (PlanPage & { status: string }) | null) : null
    if (!mounted.current) return true
    if (!body || (body.status !== 'ok' && body.status !== 'inactive')) return false
    if (version.current !== v || hasLocalEdits()) return true
    if (body.status === 'inactive') {
      setInactive(true)
      return true
    }
    const fresh: PlanPage = body
    const changed =
      JSON.stringify(fresh.answers) !== JSON.stringify(answersRef.current) ||
      JSON.stringify(fresh.questions) !== JSON.stringify(questionsRef.current)
    setPlan(fresh)
    setLocked(fresh.locked)
    if (changed) {
      answersRef.current = fresh.answers
      questionsRef.current = fresh.questions
      setAnswers(fresh.answers)
      setRevision((r) => r + 1)
    }
    return true
  }, [api])

  const reloadAfterLock = React.useCallback(async () => {
    needsReload.current = !(await reloadFromServer())
  }, [reloadFromServer])

  // A final refusal (locked / inactive / invalid) settles the bookkeeping so it is never
  // re-sent; anything else (network, 5xx) stays pending for a retry.
  // `sent` is the version the request carried: an 'invalid' answer only condemns that,
  // not edits made while it was in flight. Locked/inactive refuse every edit.
  const handleWriteStatus = React.useCallback(
    (status: unknown, sent: number): 'ok' | 'rejected' | 'network' => {
      if (status === 'ok') return 'ok'
      if (status !== 'locked' && status !== 'inactive' && status !== 'invalid') return 'network'
      if (status === 'invalid') {
        markClean(sent)
      } else {
        clearTimers()
        markClean(version.current)
      }
      if (!mounted.current) return 'rejected'
      if (status === 'inactive') {
        setInactive(true)
      } else if (status === 'locked') {
        setLocked(true)
        void reloadAfterLock()
      } else {
        // Drop the refused value from local state too.
        void reloadFromServer()
      }
      return 'rejected'
    },
    [clearTimers, markClean, reloadAfterLock, reloadFromServer]
  )

  const sendOnce = React.useCallback(
    (keepalive: boolean): Promise<'ok' | 'rejected' | 'network'> => {
      const v = version.current
      const body = JSON.stringify(answersRef.current)
      const p = fetch(api, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body,
        cache: 'no-store',
        // keepalive lets the save outlive a closing tab, but browsers cap it at 64 KB.
        keepalive: keepalive && new TextEncoder().encode(body).length <= KEEPALIVE_MAX_BYTES,
      })
        .catch(() => null)
        .then(readStatus)
        .then((status) => {
          inFlight.current = null
          const outcome = handleWriteStatus(status, v)
          if (outcome === 'ok') savedVersion.current = Math.max(savedVersion.current, v)
          return outcome
        })
      inFlight.current = p.then((o) => o === 'ok')
      return p
    },
    [api, handleWriteStatus]
  )

  // Resolves true once everything edited so far is on the server.
  const flush = React.useCallback(
    async ({ keepalive = false }: { keepalive?: boolean } = {}): Promise<boolean> => {
      clearTimers()
      for (;;) {
        if (inFlight.current) {
          if (!(await inFlight.current)) return fail()
          continue
        }
        if (!mounted.current) return false
        if (savedVersion.current >= version.current) {
          setSaveState((s) => (s === 'idle' ? s : 'saved'))
          retried.current = false
          return true
        }
        setSaveState('saving')
        const outcome = await sendOnce(keepalive)
        if (outcome === 'network') {
          // One automatic retry per failure streak; the `online` event also retries.
          if (!retried.current && mounted.current) {
            retried.current = true
            retryTimer.current = setTimeout(() => {
              retryTimer.current = null
              void flush()
            }, RETRY_MS)
          }
          return fail()
        }
        if (outcome === 'rejected') return fail()
      }
      function fail() {
        if (mounted.current) setSaveState('error')
        return false
      }
    },
    [clearTimers, sendOnce]
  )

  function setAnswer(id: string, value: Answer | undefined) {
    if (locked) return
    const next: Answers = { ...answersRef.current }
    if (value === undefined) delete next[id]
    else next[id] = value
    answersRef.current = next
    setAnswers(next)
    setMissing((m) => (m.includes(id) ? m.filter((x) => x !== id) : m))
    version.current++
    retried.current = false
    setSaveState('saving')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      void flush()
    }, DEBOUNCE_MS)
  }

  // Another device or tab may have edited: reload when this tab comes back, unless
  // our own edit is still on its way. Going hidden saves right away (phones close tabs).
  React.useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === 'hidden') {
        if (hasLocalEdits()) void flush({ keepalive: true })
      } else if (needsReload.current) {
        void reloadAfterLock()
      } else if (!hasLocalEdits()) {
        void reloadFromServer()
      }
    }
    function onOnline() {
      if (hasLocalEdits()) void flush()
      else if (needsReload.current) void reloadAfterLock()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
    }
  }, [flush, reloadAfterLock, reloadFromServer])

  // Leaving the page (client navigation, unmount) still sends a pending edit, once,
  // after any save already in flight so it can't land out of order.
  React.useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimers()
      // Reads the latest version on purpose: these refs are counters, not DOM nodes.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      if (savedVersion.current >= version.current) return
      const body = JSON.stringify(answersRef.current)
      const send = () =>
        fetch(api, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body,
          cache: 'no-store',
          keepalive: new TextEncoder().encode(body).length <= KEEPALIVE_MAX_BYTES,
        }).catch(() => null)
      void (inFlight.current ?? Promise.resolve()).then(send)
    }
  }, [api, clearTimers])

  async function sendToDj() {
    const miss = missingRequired(plan.questions, answersRef.current)
    setMissing(miss)
    if (miss.length > 0) return
    setSendState('sending')
    if (!(await flush())) return mounted.current && setSendState('error')
    const res = await fetch(`${api}/submit`, { method: 'POST', cache: 'no-store' }).catch(() => null)
    const outcome = handleWriteStatus(await readStatus(res), version.current)
    if (mounted.current) setSendState(outcome === 'ok' ? 'sent' : 'error')
  }

  if (inactive) return <InactiveLink />

  const labelId = (q: Question) => `q-${q.id}`
  const missingLabels = plan.questions.filter((q) => missing.includes(q.id)).map((q) => q.label)

  return (
    <main className="mx-auto w-full flex max-w-lg flex-col gap-6 p-4 pb-8">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">
          {plan.eventName}
          {plan.eventDate && ` · ${plan.eventDate}`}
        </p>
        <h1 className="text-2xl font-semibold">{plan.title}</h1>
        {plan.intro && <p className="whitespace-pre-line text-muted-foreground">{plan.intro}</p>}
      </header>

      {locked && (
        <Alert>
          <AlertDescription>{LOCKED_COPY}</AlertDescription>
        </Alert>
      )}

      <fieldset key={revision} disabled={locked || !hydrated} className="flex min-w-0 flex-col gap-6">
        {plan.questions.map((q) =>
          q.type === 'section' ? (
            <div key={q.id} className="flex flex-col gap-1 border-t pt-4">
              <h2 className="text-lg font-semibold">{q.label}</h2>
              {q.help && <p className="text-sm text-muted-foreground">{q.help}</p>}
            </div>
          ) : (
            <section key={q.id} aria-labelledby={labelId(q)} className="flex flex-col gap-2">
              <div className="flex flex-col gap-0.5">
                <h3 id={labelId(q)} className="font-medium">
                  {q.label}
                  {q.required && <span className="text-muted-foreground"> (required)</span>}
                </h3>
                {q.help && <p className="text-sm text-muted-foreground">{q.help}</p>}
              </div>
              <QuestionInput question={q} answer={answers[q.id]} labelledBy={labelId(q)} onChange={(v) => setAnswer(q.id, v)} />
              {missing.includes(q.id) && <p className="text-sm text-destructive">Please answer this one.</p>}
            </section>
          )
        )}
      </fieldset>

      {!locked && (
        <div className="sticky bottom-0 flex flex-col gap-2 border-t bg-background py-3">
          {missingLabels.length > 0 && (
            <Alert variant="destructive">
              <AlertDescription>Please answer: {missingLabels.join(', ')}</AlertDescription>
            </Alert>
          )}
          {sendState === 'error' && (
            <Alert variant="destructive">
              <AlertDescription>Couldn&apos;t send. Check your connection and try again.</AlertDescription>
            </Alert>
          )}
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              {saveState === 'saving' && 'Saving…'}
              {saveState === 'saved' && 'Saved'}
              {saveState === 'error' && <span className="text-destructive">Couldn&apos;t save. Check your connection.</span>}
            </p>
            <Button type="button" size="lg" disabled={!hydrated || sendState === 'sending'} onClick={() => void sendToDj()}>
              Send to DJ
            </Button>
          </div>
          {sendState === 'sent' && (
            <p className="text-sm">
              Sent to your DJ. <span className="text-muted-foreground">You can keep making changes until they finalize the plan.</span>
            </p>
          )}
        </div>
      )}

      <DjFooter footer={plan.djFooter} />
    </main>
  )
}

function QuestionInput({
  question: q,
  answer,
  labelledBy,
  onChange,
}: {
  question: Exclude<Question, { type: 'section' }>
  answer: Answer | undefined
  labelledBy: string
  onChange: (value: Answer | undefined) => void
}) {
  switch (q.type) {
    case 'short_text':
    case 'long_text':
      return (
        <TextInput
          labelledBy={labelledBy}
          multiline={q.type === 'long_text'}
          maxLength={q.type === 'long_text' ? 4000 : q.target === 'couple_introduction' ? 200 : 500}
          value={typeof answer === 'string' ? answer : ''}
          onChange={onChange}
        />
      )
    case 'single_choice':
      return (
        <ChoiceInput
          multiple={false}
          labelledBy={labelledBy}
          options={q.options}
          allowOther={q.allowOther}
          value={typeof answer === 'string' ? answer : undefined}
          onChange={onChange}
        />
      )
    case 'multi_choice':
      return (
        <ChoiceInput
          multiple
          labelledBy={labelledBy}
          options={q.options}
          allowOther={q.allowOther}
          value={Array.isArray(answer) ? (answer as string[]) : undefined}
          onChange={onChange}
        />
      )
    case 'song_list':
      return (
        <SongListInput
          labelledBy={labelledBy}
          songs={Array.isArray(answer) ? (answer as SongRef[]) : []}
          max={q.max ?? 100}
          onChange={onChange}
        />
      )
    case 'moment_song':
      return (
        <MomentSongInput
          labelledBy={labelledBy}
          allowNote={q.allowNote}
          value={(answer as MomentSongAnswer | undefined) ?? { song: null, note: '' }}
          onChange={onChange}
        />
      )
    case 'people':
      return (
        <PeopleInput
          couple={q.target.kind === 'couple'}
          people={Array.isArray(answer) ? (answer as AnnouncedPerson[]) : []}
          onChange={onChange}
        />
      )
  }
}
