import { createClient } from '@/lib/supabase/serverClient'
import { headers } from 'next/headers'

async function sendMagicLinkAction(formData: FormData) {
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
  if (error) throw error
}

export default function DjLogin() {
  return (
    <main>
      <h1>DJ login</h1>
      <form action={sendMagicLinkAction}>
        <input name="email" type="email" placeholder="you@example.com" required />
        <button type="submit">Send magic link</button>
      </form>
    </main>
  )
}
