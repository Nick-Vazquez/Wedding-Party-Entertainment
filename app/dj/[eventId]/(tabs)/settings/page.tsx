import { createTable, listTablesForEvent, updateTableFloorplanUrl } from '@/lib/db/tables'
import { setSpotifyQueuePublic } from '@/lib/db/eventsSpotifySettings'
import { getEnabledApps, setEnabledApps, type AppKey } from '@/lib/db/eventApps'
import { uploadFloorplan } from '@/lib/storage/floorplans'
import { uploadEventLogo } from '@/lib/storage/eventLogos'
import { updateEventLogoUrl, updateEventQrLogoUrl, updateEventDetails, updateEventBranding } from '@/lib/db/events'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { parseBranding, MIN_SECONDS, MAX_SECONDS } from '@/lib/domain/branding'
import { parseEventStart } from '@/lib/domain/eventTime'
import { PHASE_OVERRIDES } from '@/lib/domain/eventPhase'
import EventStartFields from './EventStartFields'
import JoinCodeCard from './JoinCodeCard'
import RecapCard from './RecapCard'
import Link from 'next/link'
import { Fragment } from 'react'
import { refresh, revalidatePath } from 'next/cache'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'

export const instant = false

const MAX_FLOORPLAN_BYTES = 8 * 1024 * 1024
const MAX_LOGO_BYTES = 4 * 1024 * 1024

// The `required` attribute on a file input is only enforced client-side; a direct
// form submission can still arrive with no file at all.
function checkImage(file: FormDataEntryValue | null, kind: string, maxBytes: number): string | File {
  if (!(file instanceof File) || file.size === 0) return `Please choose a ${kind} image to upload.`
  if (file.size > maxBytes) return `${kind[0].toUpperCase()}${kind.slice(1)} image is too large (max ${maxBytes / 1024 / 1024}MB).`
  return file
}

// Every form here reports inline through ActionForm and refreshes instead of
// redirecting, so saving one card never discards unsaved edits in another.
export default async function SettingsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params

  const { event, userId, supabase } = await requireDjOwnedEvent(eventId)

  const tables = await listTablesForEvent(eventId)
  const enabledApps = await getEnabledApps(eventId)

  const { data: eventSettings } = await supabase
    .from('events')
    .select('spotify_queue_public, branding')
    .eq('id', eventId)
    .single()
  const spotifyQueuePublic = Boolean(eventSettings?.spotify_queue_public)
  const branding = parseBranding(eventSettings?.branding)

  async function setSpotifyQueuePublicAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await setSpotifyQueuePublic(eventId, formData.get('spotifyQueuePublic') === 'on')
    refresh()
  }

  async function setShowRequesterNamesAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await updateEventBranding(eventId, { showRequesterNames: formData.get('showRequesterNames') === 'on' })
    refresh()
  }

  async function setDjFooterAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await updateEventBranding(eventId, { showDjFooter: formData.get('showDjFooter') === 'on' })
    refresh()
  }

  async function setGuestPagesAction(formData: FormData): Promise<ActionResult> {
    'use server'
    // Parsing applies the default to an unknown override.
    const { phaseOverride } = parseBranding({ phaseOverride: formData.get('phaseOverride') })
    await updateEventBranding(eventId, {
      phaseOverride,
      seatingPublished: formData.get('seatingPublished') === 'on',
      preEventRequesterNames: formData.get('preEventRequesterNames') === 'on',
    })
    refresh()
  }

  async function setDisplayAction(formData: FormData): Promise<ActionResult> {
    'use server'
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

  async function addTableAction(formData: FormData): Promise<ActionResult> {
    'use server'
    await createTable(eventId, String(formData.get('label') ?? ''))
    refresh()
  }

  async function uploadFloorplanAction(formData: FormData): Promise<ActionResult> {
    'use server'
    const tableId = String(formData.get('tableId') ?? '')
    const file = checkImage(formData.get('file'), 'floorplan', MAX_FLOORPLAN_BYTES)
    if (typeof file === 'string') return { error: file }
    // userId is already verified non-null above (redirect otherwise);
    // reuse it instead of a second auth.getUser() round trip.
    const url = await uploadFloorplan(file, userId)
    await updateTableFloorplanUrl(tableId, url)
    refresh()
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
    <main className="flex flex-col gap-4">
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

      {/* Tables come early: trivia and seating both need them. */}
      <Card>
        <CardHeader>
          <CardTitle>Tables</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ul className="flex flex-col gap-3">
            {tables.map((t) => (
              <li key={t.id} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span>{t.label}</span>
                  {t.floorplanUrl ? (
                    <img src={t.floorplanUrl} alt={`${t.label} floorplan`} width={120} />
                  ) : (
                    <span className="text-muted-foreground">no map yet</span>
                  )}
                </div>
                <ActionForm
                  action={uploadFloorplanAction}
                  successMessage="Floorplan uploaded."
                  className="flex flex-wrap items-center gap-2"
                >
                  <input type="hidden" name="tableId" value={t.id} />
                  <Input type="file" name="file" accept="image/*" required className="h-auto min-w-0 flex-1 basis-48" />
                  <SubmitButton variant="outline" pendingText="Uploading…">Upload floorplan</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
          <ActionForm action={addTableAction} successMessage="Table added." className="flex flex-wrap items-center gap-2">
            <Input name="label" placeholder="Table label" required className="min-w-0 flex-1 basis-40" />
            <SubmitButton pendingText="Adding…">Add table</SubmitButton>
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
            <Fragment key={`${branding.phaseOverride}-${branding.seatingPublished}-${branding.preEventRequesterNames}`}>
              <Label>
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
              <Label>
                <input
                  type="checkbox"
                  name="seatingPublished"
                  defaultChecked={branding.seatingPublished}
                  className="size-4"
                />
                Seating published
              </Label>
              <Label>
                <input
                  type="checkbox"
                  name="preEventRequesterNames"
                  defaultChecked={branding.preEventRequesterNames}
                  className="size-4"
                />
                Requester names visible before the event
              </Label>
            </Fragment>
            <SubmitButton className="self-start">Save guest pages</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <RecapCard eventId={eventId} keepPrivate={branding.keepRecapPrivate} />

      <Card>
        <CardHeader>
          <CardTitle>Song request names</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={setShowRequesterNamesAction} className="flex flex-col gap-3">
            <Label>
              <input
                type="checkbox"
                name="showRequesterNames"
                defaultChecked={branding.showRequesterNames}
                className="size-4"
              />
              Show requester names to guests and on the requests display during the event
            </Label>
            <SubmitButton className="self-start">Save names setting</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Spotify queue</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={setSpotifyQueuePublicAction} className="flex flex-col gap-3">
            <Label>
              <input
                type="checkbox"
                name="spotifyQueuePublic"
                defaultChecked={spotifyQueuePublic}
                className="size-4"
              />
              Show live Spotify queue on public display
            </Label>
            <SubmitButton className="self-start">Save</SubmitButton>
          </ActionForm>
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
          <CardTitle>Display</CardTitle>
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
                    defaultChecked={branding.rotationScenes.includes(scene)}
                    className="size-4"
                  />
                  {label}
                </Label>
                <Label>
                  {secondsLabel}
                  <Input
                    type="number"
                    name={field}
                    defaultValue={branding[field]}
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
                defaultValue={branding.announcementSeconds}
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
