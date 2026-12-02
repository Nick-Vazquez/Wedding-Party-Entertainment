import { createClient } from '@/lib/supabase/serverClient'
import { headers } from 'next/headers'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'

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
    <main className="flex flex-col gap-4 p-4">
      <h1 className="text-lg font-semibold">DJ login</h1>
      <form action={sendMagicLinkAction} className="flex items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" placeholder="you@example.com" required />
        </div>
        <Button type="submit">Send magic link</Button>
      </form>
    </main>
  )
}
