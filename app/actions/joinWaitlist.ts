'use server'

import { createAdminClient } from '@/lib/supabase/adminClient'
import { checkCaptcha } from '@/lib/waitlist/captcha'
import { buildUpsertRow, type ExistingSignup } from '@/lib/waitlist/merge'
import { parseWaitlistForm } from '@/lib/waitlist/schema'

export type WaitlistState =
  | { status: 'ok' }
  | { status: 'error'; error: string; fieldErrors?: Record<string, string[]> }
  | { status: 'challenge' }

const GENERIC_ERROR: WaitlistState = {
  status: 'error',
  error: 'Something went wrong. Please try again.',
}

const text = (fd: FormData, key: string) => {
  const v = fd.get(key)
  return typeof v === 'string' && v !== '' ? v : undefined
}

export async function joinWaitlist(
  _prev: WaitlistState | null,
  formData: FormData,
): Promise<WaitlistState> {
  // Honeypot: pretend success, store nothing.
  if (text(formData, 'website')) return { status: 'ok' }

  const parsed = parseWaitlistForm(formData)
  if (!parsed.ok) {
    return {
      status: 'error',
      error: 'Please fix the highlighted fields.',
      fieldErrors: parsed.fieldErrors,
    }
  }

  const outcome = await checkCaptcha({
    v3Token: text(formData, 'v3Token'),
    v2Token: text(formData, 'v2Token'),
    keys: {
      v3Secret: process.env.RECAPTCHA_V3_SECRET_KEY,
      v2Secret: process.env.RECAPTCHA_V2_SECRET_KEY,
    },
    isProduction: process.env.NODE_ENV === 'production',
  })

  let admit: { captcha: 'v2' | 'v3'; score: number | null }
  switch (outcome.kind) {
    case 'challenge':
      return { status: 'challenge' }
    case 'reject':
    case 'misconfigured':
      return GENERIC_ERROR
    case 'skipped':
      console.warn('[waitlist] reCAPTCHA keys missing; skipping verification (non-production)')
      admit = { captcha: 'v3', score: null }
      break
    case 'admit':
      admit = { captcha: outcome.captcha, score: outcome.score }
      break
  }

  const db = createAdminClient()
  const { data: existing, error: selectError } = await db
    .from('waitlist_signups')
    .select('events_per_year, event_types, dj_software')
    .eq('email', parsed.data.email)
    .maybeSingle()
  if (selectError) {
    console.error('[waitlist] select failed', selectError)
    return GENERIC_ERROR
  }

  const row = buildUpsertRow(parsed.data, existing as ExistingSignup, admit, new Date())
  const { error } = await db.from('waitlist_signups').upsert(row, { onConflict: 'email' })
  if (error) {
    console.error('[waitlist] upsert failed', error)
    return GENERIC_ERROR
  }
  return { status: 'ok' }
}
