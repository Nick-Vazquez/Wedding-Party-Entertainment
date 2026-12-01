import { createClient } from '@/lib/supabase/serverClient'

async function sendMagicLinkAction(formData: FormData) {
  'use server'
  const supabase = await createClient()
  const email = String(formData.get('email') ?? '')
  const { error } = await supabase.auth.signInWithOtp({ email })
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
