import { createClient } from '@/lib/supabase/serverClient'
import Link from 'next/link'
import { headers } from 'next/headers'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// Must match the message in migrations/0063_waitlist_signup_gate.sql.
const REJECTION_MESSAGE = 'Email is not approved for early access'

async function sendMagicLinkAction(formData: FormData): Promise<ActionResult> {
  'use server'
  const supabase = await createClient()
  const email = String(formData.get('email') ?? '')
  const headerList = await headers()
  const origin = headerList.get('origin') ?? `https://${headerList.get('host')}`
  // C4: the magic link must point back at our callback route so it can exchange
  // the PKCE `code` for a session cookie — without this, Supabase's default
  // redirect target (the site root) never establishes a DJ session.
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  })
  if (error) {
    // The error shape GoTrue returns for a before-user-created hook rejection is
    // unverified until the hook is live locally: accept a 4xx (except rate
    // limiting) or the hook's message, and fall back to the raw message otherwise.
    const clientError = error.status !== undefined && error.status >= 400 && error.status < 500 && error.status !== 429
    const rejected = clientError || error.message.includes(REJECTION_MESSAGE)
    return { error: rejected ? "That email isn't approved yet." : error.message }
  }
  return { message: 'Check your email for the magic link.' }
}

export default function DjLogin() {
  return (
    <main className="flex flex-col gap-4 p-4">
      <h1 className="text-lg font-semibold">DJ login</h1>
      <ActionForm action={sendMagicLinkAction} className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" placeholder="you@example.com" required />
        </div>
        <SubmitButton pendingText="Sending…">Send magic link</SubmitButton>
      </ActionForm>
      <p className="text-sm text-muted-foreground">
        Not on the list yet?{' '}
        <Link href="/#waitlist" className="underline">
          Join the waitlist
        </Link>
      </p>
    </main>
  )
}
