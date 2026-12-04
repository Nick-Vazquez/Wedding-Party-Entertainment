import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { unlockRecap } from '@/lib/db/recapAccess'
import { RECAP_PASS_COOKIE } from './passCookie'

export default function PasswordForm({ slug, wrong }: { slug: string; wrong: boolean }) {
  async function unlockAction(formData: FormData) {
    'use server'
    const path = `/recap/${encodeURIComponent(slug)}`
    const pass = await unlockRecap(slug, String(formData.get('password') ?? '').trim())
    if (!pass) redirect(`${path}?wrong`)
    ;(await cookies()).set(RECAP_PASS_COOKIE, pass, {
      path,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 365,
    })
    redirect(path)
  }

  return (
    <form action={unlockAction} className="flex flex-col gap-3">
      {wrong && (
        <Alert variant="destructive">
          <AlertDescription>Wrong password.</AlertDescription>
        </Alert>
      )}
      <Label className="flex flex-col items-start gap-1">
        Password
        <Input type="password" name="password" required autoCapitalize="none" />
      </Label>
      <Button type="submit">See the recap</Button>
    </form>
  )
}
