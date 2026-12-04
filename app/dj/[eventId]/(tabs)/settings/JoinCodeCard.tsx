import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { listJoinCodes, setJoinCode } from '@/lib/db/joinCodes'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import JoinCodeField from './JoinCodeField'
import { JOIN_CODE_MESSAGES } from './joinCodeMessages'

export default async function JoinCodeCard({ eventId, saved }: { eventId: string; saved?: string }) {
  const { event } = await requireDjOwnedEvent(eventId)
  const earlier = (await listJoinCodes(eventId)).filter((code) => code !== event.joinCode)
  const failure = saved?.startsWith('joincode-') ? saved.slice('joincode-'.length) : null

  async function setJoinCodeAction(formData: FormData) {
    'use server'
    const { event } = await requireDjOwnedEvent(eventId)
    const status = await setJoinCode(event, String(formData.get('joinCode') ?? ''))
    const ok = status === 'available' || status === 'own' || status === 'current'
    // The tabs layout shows the code and wouldn't re-render on a query-only redirect.
    revalidatePath('/dj/[eventId]', 'layout')
    redirect(`/dj/${eventId}/settings?saved=joincode${ok ? '' : `-${status}`}`)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Branding</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {saved === 'joincode' && (
          <Alert>
            <AlertDescription>Join code saved.</AlertDescription>
          </Alert>
        )}
        {failure && failure in JOIN_CODE_MESSAGES && (
          <Alert variant="destructive">
            <AlertDescription>{JOIN_CODE_MESSAGES[failure as keyof typeof JOIN_CODE_MESSAGES]}</AlertDescription>
          </Alert>
        )}
        <form action={setJoinCodeAction} className="flex flex-col gap-3">
          {/* Remounts so the field follows a saved change. */}
          <JoinCodeField key={event.joinCode} eventId={eventId} currentCode={event.joinCode} />
        </form>
        {earlier.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">Earlier codes still work.</p>
            <ul className="flex flex-col gap-2">
              {earlier.map((code) => (
                <li key={code}>
                  <form action={setJoinCodeAction} className="flex items-center gap-2">
                    <input type="hidden" name="joinCode" value={code} />
                    <span className="font-mono">{code}</span>
                    <Button type="submit" variant="outline" size="sm" aria-label={`Use ${code} again`}>
                      Use again
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
