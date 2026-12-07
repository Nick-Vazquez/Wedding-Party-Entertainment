import { refresh } from 'next/cache'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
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
}: {
  eventId: string
  keepPrivate: boolean
}) {
  const access = keepPrivate ? await getRecapAccess(eventId) : null
  const url = access && new URL(`/recap/${access.slug}`, getSiteOrigin()).href

  async function setPrivacyAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await requireDjOwnedEvent(eventId)
    const keepRecapPrivate = formData.get('keepRecapPrivate') === 'on'
    // Before the toggle, so the recap is never private without a way in.
    if (keepRecapPrivate) await ensureRecapAccess(eventId)
    await updateEventBranding(eventId, { keepRecapPrivate })
    refresh()
  }

  async function setPasswordAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await requireDjOwnedEvent(eventId)
    const password = parseRecapPassword(formData.get('password'))
    if (!password) return { error: `Use ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters.` }
    await setRecapPassword(eventId, password)
    refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recap</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ActionForm action={setPrivacyAction} className="flex flex-col gap-3">
          {/* Keyed so the default follows a save; inside the form so its message survives. */}
          <Label key={String(keepPrivate)}>
            <input type="checkbox" name="keepRecapPrivate" defaultChecked={keepPrivate} className="size-4" />
            Keep recap private
          </Label>
          <SubmitButton className="self-start">Save recap setting</SubmitButton>
        </ActionForm>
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
            <ActionForm
              action={setPasswordAction}
              successMessage="Password changed."
              className="flex flex-wrap items-end gap-2"
            >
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
              <SubmitButton variant="outline">Change password</SubmitButton>
            </ActionForm>
          </>
        )}
      </CardContent>
    </Card>
  )
}
