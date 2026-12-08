import Link from 'next/link'
import { refresh } from 'next/cache'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { updateEventBranding } from '@/lib/db/events'
import { parseRequesterNamesMode, requesterNamesPatch, type RequesterNamesMode } from '@/lib/domain/requester'

const OPTIONS: [RequesterNamesMode, string, string][] = [
  ['never', 'Never', 'Requests stay anonymous to guests.'],
  ['during', 'During event', 'On guest pages, the requests display and the recap once the event is live.'],
  ['always', 'Always', 'Before the event too.'],
]

// D6: the two old toggles (Settings → Guest pages, Song request names) as one choice.
export default function RequesterNamesCard({ eventId, mode }: { eventId: string; mode: RequesterNamesMode }) {
  async function setRequesterNamesAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await requireDjOwnedEvent(eventId)
    const next = parseRequesterNamesMode(formData.get('requesterNames'))
    if (!next) return { error: 'Pick when names are shown.' }
    await updateEventBranding(eventId, requesterNamesPatch(next))
    refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Requester names</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ActionForm action={setRequesterNamesAction} className="flex flex-col gap-3">
          {/* Keyed so the default follows a save; inside the form so its message survives. */}
          <fieldset key={mode} className="flex flex-col gap-3">
            <legend className="sr-only">Requester names</legend>
            {OPTIONS.map(([value, label, hint]) => (
              <Label key={value} className="items-start">
                <input
                  type="radio"
                  name="requesterNames"
                  value={value}
                  defaultChecked={mode === value}
                  className="mt-0.5 size-4"
                />
                <span className="flex flex-col gap-1">
                  {label}
                  <span className="font-normal text-muted-foreground">{hint}</span>
                </span>
              </Label>
            ))}
          </fieldset>
          <SubmitButton className="self-start">Save names setting</SubmitButton>
        </ActionForm>
        <p className="text-sm text-muted-foreground">
          Whether the event is live follows its start time or the phase set in{' '}
          <Link href={`/dj/${eventId}/details`} className="underline-offset-4 hover:underline">
            Event details
          </Link>
          . You always see names.
        </p>
      </CardContent>
    </Card>
  )
}
