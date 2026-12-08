import { refresh } from 'next/cache'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { updateEventBranding } from '@/lib/db/events'
import { parseBranding, MIN_SECONDS, MAX_SECONDS, type Branding } from '@/lib/domain/branding'

type DisplayFields = Pick<Branding, 'rotationScenes' | 'welcomeSeconds' | 'nowPlayingSeconds' | 'announcementSeconds'>

// D6: the big-screen rotation defaults sit with the display controls they feed.
export default function DisplaySettingsCard({ eventId, display }: { eventId: string; display: DisplayFields }) {
  async function setDisplayAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await requireDjOwnedEvent(eventId)
    const number = (name: string) => Math.round(Number(formData.get(name)))
    // Parsing applies the defaults to anything out of range.
    const { rotationScenes, welcomeSeconds, nowPlayingSeconds, announcementSeconds } = parseBranding({
      rotationScenes: formData.getAll('rotationScenes'),
      welcomeSeconds: number('welcomeSeconds'),
      nowPlayingSeconds: number('nowPlayingSeconds'),
      announcementSeconds: number('announcementSeconds'),
    })
    await updateEventBranding(eventId, { rotationScenes, welcomeSeconds, nowPlayingSeconds, announcementSeconds })
    refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Display rotation</CardTitle>
      </CardHeader>
      <CardContent>
        <ActionForm action={setDisplayAction} className="flex flex-col gap-3">
          {(
            [
              ['welcome', 'Rotate Welcome', 'welcomeSeconds', 'Welcome seconds'],
              ['now_playing', 'Rotate Now playing', 'nowPlayingSeconds', 'Now playing seconds'],
            ] as const
          ).map(([scene, label, field, secondsLabel]) => (
            <div key={scene} className="flex flex-wrap items-center gap-4">
              <Label>
                <input
                  type="checkbox"
                  name="rotationScenes"
                  value={scene}
                  defaultChecked={display.rotationScenes.includes(scene)}
                  className="size-4"
                />
                {label}
              </Label>
              <Label>
                {secondsLabel}
                <Input
                  type="number"
                  name={field}
                  defaultValue={display[field]}
                  min={MIN_SECONDS}
                  max={MAX_SECONDS}
                  required
                  className="w-24"
                />
              </Label>
            </div>
          ))}
          <Label>
            Announcement seconds
            <Input
              type="number"
              name="announcementSeconds"
              defaultValue={display.announcementSeconds}
              min={MIN_SECONDS}
              max={MAX_SECONDS}
              required
              className="w-24"
            />
          </Label>
          <SubmitButton className="self-start">Save display settings</SubmitButton>
        </ActionForm>
      </CardContent>
    </Card>
  )
}
