import { redirect } from 'next/navigation'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { updateEventBranding } from '@/lib/db/events'
import { ensureRecapAccess, getRecapAccess, setRecapPassword } from '@/lib/db/recapAccess'
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, parseRecapPassword } from '@/lib/domain/recapAccess'
import { getSiteOrigin } from '@/lib/siteOrigin'
import CopyButton from './CopyButton'

export default async function RecapCard({
  eventId,
  keepPrivate,
  saved,
}: {
  eventId: string
  keepPrivate: boolean
  saved?: string
}) {
  const access = keepPrivate ? await getRecapAccess(eventId) : null
  const url = access && new URL(`/recap/${access.slug}`, getSiteOrigin()).href

  async function setPrivacyAction(formData: FormData) {
    'use server'
    await requireDjOwnedEvent(eventId)
    const keepRecapPrivate = formData.get('keepRecapPrivate') === 'on'
    // Before the toggle, so the recap is never private without a way in.
    if (keepRecapPrivate) await ensureRecapAccess(eventId)
    await updateEventBranding(eventId, { keepRecapPrivate })
    redirect(`/dj/${eventId}/settings?saved=recap`)
  }

  async function setPasswordAction(formData: FormData) {
    'use server'
    await requireDjOwnedEvent(eventId)
    const password = parseRecapPassword(formData.get('password'))
    if (!password) redirect(`/dj/${eventId}/settings?saved=recappassword-invalid`)
    await setRecapPassword(eventId, password)
    redirect(`/dj/${eventId}/settings?saved=recappassword`)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recap</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {(saved === 'recap' || saved === 'recappassword') && (
          <Alert>
            <AlertDescription>{saved === 'recap' ? 'Saved.' : 'Password changed.'}</AlertDescription>
          </Alert>
        )}
        {saved === 'recappassword-invalid' && (
          <Alert variant="destructive">
            <AlertDescription>
              Use {MIN_PASSWORD_LENGTH} to {MAX_PASSWORD_LENGTH} characters.
            </AlertDescription>
          </Alert>
        )}
        <form key={String(keepPrivate)} action={setPrivacyAction} className="flex flex-col gap-3">
          <Label>
            <input type="checkbox" name="keepRecapPrivate" defaultChecked={keepPrivate} className="size-4" />
            Keep recap private
          </Label>
          <Button type="submit" className="self-start">Save recap setting</Button>
        </form>
        {access && url && (
          <>
            <div className="flex items-center gap-2">
              <span data-testid="recap-url" className="min-w-0 font-mono text-sm break-all">{url}</span>
              <CopyButton value={url} label="Copy recap link" />
            </div>
            <div className="flex items-center gap-2">
              <span data-testid="recap-password" className="font-mono text-sm break-all">{access.password}</span>
              <CopyButton value={access.password} label="Copy recap password" />
            </div>
            <form key={access.password} action={setPasswordAction} className="flex items-end gap-2">
              <Label className="flex flex-col items-start gap-1">
                New password
                <Input
                  name="password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  autoCapitalize="none"
                />
              </Label>
              <Button type="submit" variant="outline">Change password</Button>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  )
}
