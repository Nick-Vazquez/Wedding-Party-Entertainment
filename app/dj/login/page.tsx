import { createClient } from '@/lib/supabase/serverClient'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { formFields, otpRequestSchema, otpVerifySchema, passwordLoginSchema } from '@/lib/domain/authForms'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'

export const instant = false

// Carries the address from "email me a code" to the code form without putting it in the URL.
const PENDING_EMAIL_COOKIE = 'dj_login_email'

const errors: Record<string, string> = {
  credentials: 'That email and password don’t match. Use a sign-in code if you haven’t set a password.',
  email: 'Enter a valid email address.',
  send: 'We couldn’t send a code right now. Wait a minute and try again.',
  code: 'That code is wrong or has expired. Check the latest email, or send a new code.',
}

async function passwordLoginAction(formData: FormData) {
  'use server'
  const parsed = passwordLoginSchema.safeParse(formFields(formData, ['email', 'password']))
  if (!parsed.success) redirect('/dj/login?error=credentials')
  const supabase = await createClient()
  // One generic error for every failure, so the form can't be used to check which emails have accounts.
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) redirect('/dj/login?error=credentials')
  redirect('/dj')
}

async function sendCodeAction(formData: FormData) {
  'use server'
  const parsed = otpRequestSchema.safeParse(formFields(formData, ['email']))
  if (!parsed.success) redirect('/dj/login?error=email')
  const supabase = await createClient()
  const headerList = await headers()
  const origin = headerList.get('origin') ?? `https://${headerList.get('host')}`
  // The same email carries a 6-digit code and a magic link. The link must point
  // back at our callback route so it can exchange the PKCE `code` for a session.
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  })
  if (error) redirect('/dj/login?error=send')
  ;(await cookies()).set(PENDING_EMAIL_COOKIE, parsed.data.email, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60,
    path: '/dj/login',
  })
  redirect('/dj/login?step=code')
}

async function verifyCodeAction(formData: FormData) {
  'use server'
  const cookieStore = await cookies()
  const email = cookieStore.get(PENDING_EMAIL_COOKIE)?.value ?? ''
  const parsed = otpVerifySchema.safeParse({ email, token: String(formData.get('token') ?? '') })
  if (!parsed.success) redirect(email ? '/dj/login?step=code&error=code' : '/dj/login')
  const supabase = await createClient()
  // 'email' covers both first-time sign-up codes and returning-user codes.
  const { error } = await supabase.auth.verifyOtp({ ...parsed.data, type: 'email' })
  if (error) redirect('/dj/login?step=code&error=code')
  cookieStore.delete({ name: PENDING_EMAIL_COOKIE, path: '/dj/login' })
  redirect('/dj')
}

export default async function DjLogin({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; error?: string }>
}) {
  const { step, error } = await searchParams
  const pendingEmail = (await cookies()).get(PENDING_EMAIL_COOKIE)?.value
  const showCodeStep = step === 'code' && pendingEmail

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-4 p-4">
      <h1 className="text-lg font-semibold">DJ login</h1>
      {error && errors[error] && (
        <Alert variant="destructive">
          <AlertDescription>{errors[error]}</AlertDescription>
        </Alert>
      )}

      {showCodeStep ? (
        <form action={verifyCodeAction} className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            We emailed a 6-digit code to <span className="font-medium text-foreground">{pendingEmail}</span>. You
            can also tap the link in that email.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="token">Sign-in code</Label>
            <Input
              id="token"
              name="token"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\s*(\d\s*){6}"
              maxLength={12}
              required
              autoFocus
            />
          </div>
          <Button type="submit">Sign in</Button>
          <Link href="/dj/login" className="text-sm text-muted-foreground hover:underline">
            Use a different email
          </Link>
        </form>
      ) : (
        <form action={passwordLoginAction} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" />
            <p className="text-xs text-muted-foreground">No password? Leave it blank and get a code by email.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Sign in</Button>
            {/* formNoValidate: the code button must work with the password field empty. */}
            <Button type="submit" variant="outline" formAction={sendCodeAction} formNoValidate>
              Email me a code
            </Button>
          </div>
        </form>
      )}
    </main>
  )
}
