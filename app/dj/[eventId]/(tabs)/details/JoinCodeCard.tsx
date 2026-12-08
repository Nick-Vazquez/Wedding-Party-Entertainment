import { revalidatePath } from 'next/cache'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { listJoinCodes, setJoinCode } from '@/lib/db/joinCodes'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
import JoinCodeField from './JoinCodeField'
import { JOIN_CODE_MESSAGES } from './joinCodeMessages'

export default async function JoinCodeCard({ eventId }: { eventId: string }) {
  const { event } = await requireDjOwnedEvent(eventId)
  const earlier = (await listJoinCodes(eventId)).filter((code) => code !== event.joinCode)

  async function setJoinCodeAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const { event } = await requireDjOwnedEvent(eventId)
    const status = await setJoinCode(event, String(formData.get('joinCode') ?? ''))
    const ok = status === 'available' || status === 'own' || status === 'current'
    if (!ok) return { error: JOIN_CODE_MESSAGES[status] }
    // The tabs layout shows the code.
    revalidatePath('/dj/[eventId]', 'layout')
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Branding</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ActionForm action={setJoinCodeAction} successMessage="Join code saved." className="flex flex-col gap-3">
          {/* Remounts so the field follows a saved change. */}
          <JoinCodeField key={event.joinCode} eventId={eventId} currentCode={event.joinCode} />
        </ActionForm>
        {earlier.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">Earlier codes still work.</p>
            <ul className="flex flex-col gap-2">
              {earlier.map((code) => (
                <li key={code}>
                  <ActionForm action={setJoinCodeAction} successMessage="Join code saved." className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="joinCode" value={code} />
                    <span className="font-mono">{code}</span>
                    <SubmitButton variant="outline" size="sm" aria-label={`Use ${code} again`}>
                      Use again
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
