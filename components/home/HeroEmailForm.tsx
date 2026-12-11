'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { waitlistSchema } from '@/lib/waitlist/schema'
import { useRecaptcha } from './useRecaptcha'
import { useWaitlist } from './WaitlistProvider'

const emailRule = waitlistSchema.shape.email

// Doesn't post: validates, hands the email to the full form, and scrolls to it.
export function HeroEmailForm() {
  const { email, setEmail, requestNameFocus } = useWaitlist()
  const { arm } = useRecaptcha()
  const [error, setError] = useState<string | null>(null)

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const parsed = emailRule.safeParse(email)
    if (!parsed.success) {
      setError('Enter a valid email address.')
      return
    }
    setError(null)
    setEmail(parsed.data)
    document.getElementById('waitlist')?.scrollIntoView({ behavior: 'smooth' })
    requestNameFocus()
  }

  return (
    <form onSubmit={onSubmit} noValidate className="w-full max-w-md">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-label="Email"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'hero-email-error' : undefined}
          value={email}
          onFocus={arm}
          onChange={(e) => setEmail(e.target.value)}
          className="h-11 flex-1 rounded-full bg-card px-4 text-foreground"
        />
        <Button type="submit" className="h-11 rounded-full px-6">
          Get early access
        </Button>
      </div>
      {error && (
        <p id="hero-email-error" role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  )
}
