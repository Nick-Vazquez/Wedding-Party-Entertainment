'use client'

import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import { SubmitButton } from '@/components/ActionForm'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { joinWaitlist, type WaitlistState } from '@/app/actions/joinWaitlist'
import { DJ_SOFTWARE, EVENT_TYPES, EVENTS_PER_YEAR, type Option } from '@/lib/waitlist/options'
import { appendTokens } from './appendTokens'
import { useRecaptcha } from './useRecaptcha'
import { useWaitlist } from './WaitlistProvider'

function Chip({
  type,
  name,
  option,
  checked,
  onChange,
}: {
  type: 'checkbox' | 'radio'
  name: string
  option: Option
  checked: boolean
  onChange: () => void
}) {
  return (
    <label className="cursor-pointer">
      <input
        type={type}
        name={name}
        value={option.key}
        checked={checked}
        onChange={onChange}
        className="peer sr-only"
      />
      <span className="inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-sm text-muted-foreground transition-colors select-none hover:text-foreground peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background">
        {option.label}
      </span>
    </label>
  )
}

function FieldError({ id, messages }: { id: string; messages?: string[] }) {
  if (!messages?.length) return null
  return (
    <p id={id} className="text-sm text-destructive">
      {messages[0]}
    </p>
  )
}

const toggle = (xs: string[], key: string) =>
  xs.includes(key) ? xs.filter((x) => x !== key) : [...xs, key]

export function WaitlistForm() {
  const { email, setEmail, focusNameNonce } = useWaitlist()
  const { arm, getV3Token, renderV2, resetV2 } = useRecaptcha()
  const [state, formAction, isPending] = useActionState<WaitlistState | null, FormData>(
    joinWaitlist,
    null,
  )

  // React 19 resets the form's DOM after an action. Every field is controlled from
  // state, so values (and the shared email) survive an error or challenge result.
  const [name, setName] = useState('')
  const [eventsPerYear, setEventsPerYear] = useState('')
  const [eventTypes, setEventTypes] = useState<string[]>([])
  const [djSoftware, setDjSoftware] = useState<string[]>([])
  const [v2Token, setV2Token] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [challengeFailed, setChallengeFailed] = useState(false)
  const challengeRef = useRef<HTMLDivElement>(null)

  const showChallenge = state?.status === 'challenge'

  // The container exists only while status is 'challenge', so each (re)appearance
  // is a fresh node and a fresh widget.
  useEffect(() => {
    if (!showChallenge || !challengeRef.current) return
    setChallengeFailed(false)
    renderV2(challengeRef.current, setV2Token, () => setChallengeFailed(true))
  }, [showChallenge, renderV2])

  useEffect(() => {
    if (focusNameNonce > 0) document.getElementById('waitlist-name')?.focus({ preventScroll: true })
  }, [focusNameNonce])

  async function submit(formData: FormData) {
    setSubmitting(true)
    try {
      // A v2 solution supersedes v3; tokens are single use, so reset the widget.
      const token = v2Token
      const v3Token = token ? null : await getV3Token()
      appendTokens(formData, { v3Token, v2Token: token })
      if (showChallenge) {
        resetV2()
        setV2Token(null)
      }
      startTransition(() => formAction(formData))
    } finally {
      setSubmitting(false)
    }
  }

  if (state?.status === 'ok') {
    return (
      <div role="status" className="rounded-2xl border border-border bg-card p-8 text-center">
        <h3 className="text-xl font-semibold text-foreground">You&apos;re on the list.</h3>
        <p className="mt-2 text-muted-foreground">
          Thanks for signing up. We&apos;ll be in touch when your spot opens.
        </p>
      </div>
    )
  }

  const fieldErrors = state?.status === 'error' ? state.fieldErrors : undefined

  return (
    <form action={submit} className="flex flex-col gap-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="waitlist-email">Email</Label>
          <Input
            id="waitlist-email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onFocus={arm}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors?.email ? true : undefined}
            aria-describedby={fieldErrors?.email ? 'waitlist-email-error' : undefined}
            className="h-11 rounded-xl bg-card px-4"
          />
          <FieldError id="waitlist-email-error" messages={fieldErrors?.email} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="waitlist-name">Name</Label>
          <Input
            id="waitlist-name"
            type="text"
            name="name"
            autoComplete="name"
            required
            value={name}
            onFocus={arm}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={fieldErrors?.name ? true : undefined}
            aria-describedby={fieldErrors?.name ? 'waitlist-name-error' : undefined}
            className="h-11 rounded-xl bg-card px-4"
          />
          <FieldError id="waitlist-name-error" messages={fieldErrors?.name} />
        </div>
      </div>

      <fieldset
        className="flex flex-col gap-3"
        aria-invalid={fieldErrors?.eventsPerYear ? true : undefined}
        aria-describedby={fieldErrors?.eventsPerYear ? 'waitlist-events-error' : undefined}
      >
        <legend className="mb-1 text-sm font-medium text-foreground">
          Events per year <span className="font-normal text-muted-foreground">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {EVENTS_PER_YEAR.map((o) => (
            <Chip
              key={o.key}
              type="radio"
              name="eventsPerYear"
              option={o}
              checked={eventsPerYear === o.key}
              onChange={() => setEventsPerYear(o.key)}
            />
          ))}
        </div>
        <FieldError id="waitlist-events-error" messages={fieldErrors?.eventsPerYear} />
      </fieldset>

      <fieldset
        className="flex flex-col gap-3"
        aria-invalid={fieldErrors?.eventTypes ? true : undefined}
        aria-describedby={fieldErrors?.eventTypes ? 'waitlist-types-error' : undefined}
      >
        <legend className="mb-1 text-sm font-medium text-foreground">
          What do you play? <span className="font-normal text-muted-foreground">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {EVENT_TYPES.map((o) => (
            <Chip
              key={o.key}
              type="checkbox"
              name="eventTypes"
              option={o}
              checked={eventTypes.includes(o.key)}
              onChange={() => setEventTypes((xs) => toggle(xs, o.key))}
            />
          ))}
        </div>
        <FieldError id="waitlist-types-error" messages={fieldErrors?.eventTypes} />
      </fieldset>

      <fieldset
        className="flex flex-col gap-3"
        aria-invalid={fieldErrors?.djSoftware ? true : undefined}
        aria-describedby={fieldErrors?.djSoftware ? 'waitlist-software-error' : undefined}
      >
        <legend className="mb-1 text-sm font-medium text-foreground">
          DJ software <span className="font-normal text-muted-foreground">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {DJ_SOFTWARE.map((o) => (
            <Chip
              key={o.key}
              type="checkbox"
              name="djSoftware"
              option={o}
              checked={djSoftware.includes(o.key)}
              onChange={() => setDjSoftware((xs) => toggle(xs, o.key))}
            />
          ))}
        </div>
        <FieldError id="waitlist-software-error" messages={fieldErrors?.djSoftware} />
      </fieldset>

      {/* Honeypot: bots fill it, people never see it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      {showChallenge && (
        <div className="flex flex-col gap-3">
          <p role="alert" className="text-sm text-foreground">
            {challengeFailed
              ? "We couldn't load the verification check. Disable content blockers for this page or try again."
              : "Please confirm you're not a robot, then submit again."}
          </p>
          <div ref={challengeRef} />
        </div>
      )}

      {state?.status === 'error' && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="flex flex-col gap-3">
        <SubmitButton
          busy={submitting || isPending}
          pendingText="Joining…"
          className="h-11 self-start rounded-full px-6"
        >
          Join the waitlist
        </SubmitButton>
        <p className="text-xs text-muted-foreground">
          This site is protected by reCAPTCHA and the Google{' '}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Privacy Policy
          </a>{' '}
          and{' '}
          <a
            href="https://policies.google.com/terms"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Terms of Service
          </a>{' '}
          apply.
        </p>
      </div>
    </form>
  )
}
