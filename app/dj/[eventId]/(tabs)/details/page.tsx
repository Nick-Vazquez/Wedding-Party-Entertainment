import { getEnabledApps, setEnabledApps, type AppKey } from '@/lib/db/eventApps'
import { checkImage, MAX_LOGO_BYTES } from '@/lib/storage/checkImage'
import { uploadEventLogo } from '@/lib/storage/eventLogos'
import { updateEventLogoUrl, updateEventQrLogoUrl, updateEventDetails, updateEventBranding } from '@/lib/db/events'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { parseBranding } from '@/lib/domain/branding'
import { parseEventStart } from '@/lib/domain/eventTime'
import { PHASE_OVERRIDES } from '@/lib/domain/eventPhase'
import EventStartFields from './EventStartFields'
import JoinCodeCard from './JoinCodeCard'
import Link from 'next/link'
import { refresh, revalidatePath } from 'next/cache'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'

export const instant = false

// Every form here reports inline through ActionForm and refreshes instead of
// redirecting, so saving one card never discards unsaved edits in another.
export default async function DetailsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params

  const { event, userId, supabase } = await requireDjOwnedEvent(eventId)

  const enabledApps = await getEnabledApps(eventId)

  const { data: eventSettings } = await supabase
    .from('events')
    .select('branding')
    .eq('id', eventId)
    .single()
  const branding = parseBranding(eventSettings?.branding)

  async function setDjFooterAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await updateEventBranding(eventId, { showDjFooter: formData.get('showDjFooter') === 'on' })
    refresh()
  }

  async function setGuestPagesAction(formData: FormData): Promise<ActionResult> {
    'use server'
    // Parsing applies the default to an unknown override. Seating published has its
    // own action on the Guests tab; this patch leaves it alone (S9).
    // Requester names moved to Song Requests (D6); this patch leaves them alone too.
    const { phaseOverride } = parseBranding({ phaseOverride: formData.get('phaseOverride') })
    await updateEventBranding(eventId, { phaseOverride })
    // The section nav orders the phone drawer by phase.
    revalidatePath('/dj/[eventId]', 'layout')
  }

  async function updateEventDetailsAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const name = String(formData.get('name') ?? '').trim()
    if (!name) return { error: 'Event name is required.' }
    const subtitle = String(formData.get('subtitle') ?? '').trim() || null
    const start = parseEventStart({
      date: String(formData.get('eventDate') ?? ''),
      time: String(formData.get('eventTime') ?? ''),
      timezone: String(formData.get('timezone') ?? '').trim(),
    })
    await updateEventDetails(eventId, { name, subtitle, ...start })
    // The tabs layout shows the event name.
    revalidatePath('/dj/[eventId]', 'layout')
  }

  async function uploadLogoAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const file = checkImage(formData.get('file'), 'logo', MAX_LOGO_BYTES)
    if (typeof file === 'string') return { error: file }
    const url = await uploadEventLogo(file, userId)
    await updateEventLogoUrl(eventId, url)
    refresh()
  }

  async function uploadQrLogoAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const file = checkImage(formData.get('file'), 'logo', MAX_LOGO_BYTES)
    if (typeof file === 'string') return { error: file }
    const url = await uploadEventLogo(file, userId)
    await updateEventQrLogoUrl(eventId, url)
    refresh()
  }

  async function setEnabledAppsAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const rawApps = formData.getAll('apps')
    const apps = rawApps.filter((a): a is AppKey => a === 'trivia' || a === 'song_requests')
    await setEnabledApps(eventId, apps)
    // The (tabs)/layout.tsx tab nav independently calls getEnabledApps; refetch it too.
    revalidatePath('/dj/[eventId]', 'layout')
  }

  return (
    <main className="flex max-w-3xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Event details</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={updateEventDetailsAction} successMessage="Event details saved." className="flex flex-col gap-3">
            <Label className="flex flex-col items-start gap-1">
              Event name
              <Input name="name" defaultValue={event.name} required />
            </Label>
            <Label className="flex flex-col items-start gap-1">
              Subtitle
              <Input name="subtitle" defaultValue={event.subtitle ?? ''} placeholder="e.g. DJ Trivia Night" />
            </Label>
            <EventStartFields startsAt={event.startsAt} timezone={event.timezone} />
            <SubmitButton className="self-start">Save</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <JoinCodeCard eventId={eventId} />

      <Card>
        <CardHeader>
          <CardTitle>Apps</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={setEnabledAppsAction} className="flex flex-col gap-3">
            <Label>
              <input
                type="checkbox"
                name="apps"
                value="trivia"
                defaultChecked={enabledApps.includes('trivia')}
                className="size-4"
              />
              Trivia
            </Label>
            <Label>
              <input
                type="checkbox"
                name="apps"
                value="song_requests"
                defaultChecked={enabledApps.includes('song_requests')}
                className="size-4"
              />
              Song Requests
            </Label>
            <SubmitButton className="self-start">Save</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Guest pages</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={setGuestPagesAction} className="flex flex-col gap-3">
            {/* Keyed so the uncontrolled defaults follow a save; inside the form so its message survives. */}
            <Label key={branding.phaseOverride}>
              Phase
              <select
                name="phaseOverride"
                defaultValue={branding.phaseOverride}
                className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
              >
                {PHASE_OVERRIDES.map((value) => (
                  <option key={value} value={value}>
                    {{ auto: 'Auto (live 2 hours before start)', 'pre-event': 'Pre-event', live: 'Live' }[value]}
                  </option>
                ))}
              </select>
            </Label>
            <SubmitButton className="self-start">Save guest pages</SubmitButton>
          </ActionForm>
          {/* S9: settings that moved to the section they control. */}
          <ul className="mt-3 flex flex-col gap-1 text-sm text-muted-foreground">
            <li>
              <Link href={`/dj/${eventId}/guests`} className="hover:underline">
                Publish seating from Guests
              </Link>
            </li>
            {enabledApps.includes('song_requests') && (
              <li>
                <Link href={`/dj/${eventId}/song-requests`} className="hover:underline">
                  Requester names are set in Song Requests
                </Link>
              </li>
            )}
            <li>
              <Link href={`/dj/${eventId}/live`} className="hover:underline">
                Display rotation and the Spotify queue are on Live
              </Link>
            </li>
            <li>
              <Link href={`/dj/${eventId}/export`} className="hover:underline">
                Recap privacy is on Export
              </Link>
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>DJ footer</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ActionForm action={setDjFooterAction} className="flex flex-col gap-3">
            <Label>
              <input
                type="checkbox"
                name="showDjFooter"
                defaultChecked={branding.showDjFooter}
                className="size-4"
              />
              Show DJ footer
            </Label>
            <SubmitButton className="self-start">Save</SubmitButton>
          </ActionForm>
          <Link href="/dj/account" className="text-sm text-muted-foreground hover:underline">
            Edit your business profile
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>QR Code</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <img src={`/api/dj/${eventId}/qrcode?format=svg&code=${event.joinCode}`} alt="Event QR code" width={200} height={200} />
          <div className="flex flex-wrap gap-2">
            <a href={`/api/dj/${eventId}/qrcode?format=png`} download>
              <Button type="button" variant="outline">Download PNG</Button>
            </a>
            <a href={`/api/dj/${eventId}/qrcode?format=svg`} download>
              <Button type="button" variant="outline">Download SVG</Button>
            </a>
          </div>

          <div className="flex flex-col gap-2">
            <Label>QR logo (overrides the header logo on the QR only)</Label>
            {event.qrLogoUrl && <img src={event.qrLogoUrl} alt="QR logo" width={80} />}
            <ActionForm action={uploadQrLogoAction} successMessage="QR logo saved." className="flex flex-wrap items-center gap-2">
              <Input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="h-auto min-w-0 flex-1 basis-48" />
              <SubmitButton variant="outline" pendingText="Uploading…">Upload QR logo</SubmitButton>
            </ActionForm>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Header logo</Label>
            {event.logoUrl && <img src={event.logoUrl} alt="Event logo" width={80} />}
            <ActionForm action={uploadLogoAction} successMessage="Header logo saved." className="flex flex-wrap items-center gap-2">
              <Input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="h-auto min-w-0 flex-1 basis-48" />
              <SubmitButton variant="outline" pendingText="Uploading…">Upload header logo</SubmitButton>
            </ActionForm>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
