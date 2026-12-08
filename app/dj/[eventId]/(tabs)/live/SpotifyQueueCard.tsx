import { refresh } from 'next/cache'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { setSpotifyQueuePublic } from '@/lib/db/eventsSpotifySettings'

// D6: controls what the projector shows, so it sits on Live.
export default function SpotifyQueueCard({ eventId, isPublic }: { eventId: string; isPublic: boolean }) {
  async function setSpotifyQueuePublicAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await requireDjOwnedEvent(eventId)
    await setSpotifyQueuePublic(eventId, formData.get('spotifyQueuePublic') === 'on')
    refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Spotify queue</CardTitle>
      </CardHeader>
      <CardContent>
        <ActionForm action={setSpotifyQueuePublicAction} className="flex flex-col gap-3">
          <Label key={String(isPublic)}>
            <input type="checkbox" name="spotifyQueuePublic" defaultChecked={isPublic} className="size-4" />
            Show live Spotify queue on public display
          </Label>
          <SubmitButton className="self-start">Save</SubmitButton>
        </ActionForm>
      </CardContent>
    </Card>
  )
}
