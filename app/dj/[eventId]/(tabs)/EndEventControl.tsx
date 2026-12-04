import { revalidatePath } from 'next/cache'
import { Button } from '@/components/ui/button'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { endEvent, reopenEvent } from '@/lib/db/events'
import { parseBranding } from '@/lib/domain/branding'
import { currentPhase } from '@/lib/guestPhase'

export default async function EndEventControl({ eventId }: { eventId: string }) {
  const { event } = await requireDjOwnedEvent(eventId)
  // Whether it has ended doesn't depend on the guest-page phase override.
  const ended = currentPhase({ ...event, branding: parseBranding({}) }).phase === 'ended'

  async function toggleAction() {
    'use server'
    await requireDjOwnedEvent(eventId)
    await (ended ? reopenEvent(eventId) : endEvent(eventId))
    revalidatePath('/dj/[eventId]', 'layout')
  }

  return (
    <form action={toggleAction} className="flex items-center gap-2">
      {ended && <span className="text-sm text-muted-foreground">Event ended</span>}
      <Button type="submit" variant="outline" size="sm">
        {ended ? 'Reopen' : 'End event'}
      </Button>
    </form>
  )
}
