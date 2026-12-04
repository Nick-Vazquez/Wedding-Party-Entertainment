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
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'

export const instant = false

export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>
  searchParams: Promise<{ saved?: string }>
}) {
  const { eventId } = await params
  const { saved } = await searchParams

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

  async function setSpotifyQueuePublicAction(formData: FormData) {
    'use server'
    await setSpotifyQueuePublic(eventId, formData.get('spotifyQueuePublic') === 'on')
    redirect(`/dj/${eventId}/settings?saved=spotify`)
  }

  async function setShowRequesterNamesAction(formData: FormData) {
    'use server'
    await updateEventBranding(eventId, { showRequesterNames: formData.get('showRequesterNames') === 'on' })
    redirect(`/dj/${eventId}/settings?saved=requesternames`)
  }

  async function setDjFooterAction(formData: FormData) {
    'use server'
    await updateEventBranding(eventId, { showDjFooter: formData.get('showDjFooter') === 'on' })
    redirect(`/dj/${eventId}/settings?saved=djfooter`)
  }

  async function setGuestPagesAction(formData: FormData) {
    'use server'
    // Parsing applies the default to an unknown override.
    const { phaseOverride } = parseBranding({ phaseOverride: formData.get('phaseOverride') })
    await updateEventBranding(eventId, {
      phaseOverride,
      seatingPublished: formData.get('seatingPublished') === 'on',
      preEventRequesterNames: formData.get('preEventRequesterNames') === 'on',
    })
    redirect(`/dj/${eventId}/settings?saved=guestpages`)
  }

  async function setDisplayAction(formData: FormData) {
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
    redirect(`/dj/${eventId}/settings?saved=display`)
  }

  async function addTableAction(formData: FormData) {
    'use server'
    await createTable(eventId, String(formData.get('label') ?? ''))
    redirect(`/dj/${eventId}/settings?saved=table`)
  }

  async function uploadFloorplanAction(formData: FormData) {
    'use server'
    const tableId = String(formData.get('tableId') ?? '')
    const file = formData.get('file')
    // The `required` attribute on the file input is only enforced client-side;
    // a direct form submission (or a client that skips it) can still land here
    // with no file at all.
    if (!(file instanceof File) || file.size === 0) {
      throw new Error('Please choose a floorplan image to upload.')
    }
    const MAX_FLOORPLAN_BYTES = 8 * 1024 * 1024
    if (file.size > MAX_FLOORPLAN_BYTES) {
      throw new Error('Floorplan image is too large (max 8MB).')
    }
    // userId is already verified non-null above (redirect otherwise);
    // reuse it instead of a second auth.getUser() round trip.
    const url = await uploadFloorplan(file, userId)
    await updateTableFloorplanUrl(tableId, url)
    redirect(`/dj/${eventId}/settings`)
  }

  async function updateEventDetailsAction(formData: FormData) {
    'use server'
    const name = String(formData.get('name') ?? '').trim()
    if (!name) {
      throw new Error('Event name is required.')
    }
    const subtitle = String(formData.get('subtitle') ?? '').trim() || null
    const start = parseEventStart({
      date: String(formData.get('eventDate') ?? ''),
      time: String(formData.get('eventTime') ?? ''),
      timezone: String(formData.get('timezone') ?? '').trim(),
    })
    await updateEventDetails(eventId, { name, subtitle, ...start })
    redirect(`/dj/${eventId}/settings?saved=details`)
  }

  async function uploadLogoAction(formData: FormData) {
    'use server'
    const file = formData.get('file')
    if (!(file instanceof File) || file.size === 0) {
      throw new Error('Please choose a logo image to upload.')
    }
    const MAX_LOGO_BYTES = 4 * 1024 * 1024
    if (file.size > MAX_LOGO_BYTES) {
      throw new Error('Logo image is too large (max 4MB).')
    }
    const url = await uploadEventLogo(file, userId)
    await updateEventLogoUrl(eventId, url)
    redirect(`/dj/${eventId}/settings?saved=logo`)
  }

  async function uploadQrLogoAction(formData: FormData) {
    'use server'
    const file = formData.get('file')
    if (!(file instanceof File) || file.size === 0) {
      throw new Error('Please choose a logo image to upload.')
    }
    const MAX_LOGO_BYTES = 4 * 1024 * 1024
    if (file.size > MAX_LOGO_BYTES) {
      throw new Error('Logo image is too large (max 4MB).')
    }
    const url = await uploadEventLogo(file, userId)
    await updateEventQrLogoUrl(eventId, url)
    redirect(`/dj/${eventId}/settings?saved=qrlogo`)
  }

  async function setEnabledAppsAction(formData: FormData) {
    'use server'
    const rawApps = formData.getAll('apps')
    const apps = rawApps.filter((a): a is AppKey => a === 'trivia' || a === 'song_requests')
    await setEnabledApps(eventId, apps)
    // The redirect below is to the same pathname, just a different ?saved=
    // query param — the App Router does not re-render ancestor layout
    // segments on a navigation that only changes searchParams, so the
    // (tabs)/layout.tsx tab nav (which independently calls getEnabledApps)
    // would otherwise keep showing the pre-mutation tab list until a manual
    // reload. Force that layout segment to refetch.
    revalidatePath('/dj/[eventId]', 'layout')
    redirect(`/dj/${eventId}/settings?saved=apps`)
  }

  return (
    <main className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Event details</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'details' && (
            <Alert>
              <AlertDescription>Event details saved.</AlertDescription>
            </Alert>
          )}
          <form action={updateEventDetailsAction} className="flex flex-col gap-3">
            <Label className="flex flex-col items-start gap-1">
              Event name
              <Input name="name" defaultValue={event.name} required />
            </Label>
            <Label className="flex flex-col items-start gap-1">
              Subtitle
              <Input name="subtitle" defaultValue={event.subtitle ?? ''} placeholder="e.g. DJ Trivia Night" />
            </Label>
            <EventStartFields startsAt={event.startsAt} timezone={event.timezone} />
            <Button type="submit" className="self-start">Save</Button>
          </form>
        </CardContent>
      </Card>

      <JoinCodeCard eventId={eventId} saved={saved} />

      <Card>
        <CardHeader>
          <CardTitle>Apps</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'apps' && (
            <Alert>
              <AlertDescription>Saved.</AlertDescription>
            </Alert>
          )}
          <form action={setEnabledAppsAction} className="flex flex-col gap-3">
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
            <Button type="submit">Save</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Guest pages</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'guestpages' && (
            <Alert>
              <AlertDescription>Saved.</AlertDescription>
            </Alert>
          )}
          {/* keyed so the uncontrolled defaults follow a save */}
          <form
            key={`${branding.phaseOverride}-${branding.seatingPublished}-${branding.preEventRequesterNames}`}
            action={setGuestPagesAction}
            className="flex flex-col gap-3"
          >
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
            <Button type="submit" className="self-start">Save guest pages</Button>
          </form>
        </CardContent>
      </Card>

      <RecapCard eventId={eventId} keepPrivate={branding.keepRecapPrivate} saved={saved} />

      <Card>
        <CardHeader>
          <CardTitle>Song request names</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'requesternames' && (
            <Alert>
              <AlertDescription>Saved.</AlertDescription>
            </Alert>
          )}
          <form action={setShowRequesterNamesAction} className="flex flex-col gap-3">
            <Label>
              <input
                type="checkbox"
                name="showRequesterNames"
                defaultChecked={branding.showRequesterNames}
                className="size-4"
              />
              Show requester names to guests and on the requests display during the event
            </Label>
            <Button type="submit">Save names setting</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Spotify queue</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'spotify' && (
            <Alert>
              <AlertDescription>Saved.</AlertDescription>
            </Alert>
          )}
          <form action={setSpotifyQueuePublicAction} className="flex flex-col gap-3">
            <Label>
              <input
                type="checkbox"
                name="spotifyQueuePublic"
                defaultChecked={spotifyQueuePublic}
                className="size-4"
              />
              Show live Spotify queue on public display
            </Label>
            <Button type="submit">Save</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>DJ footer</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'djfooter' && (
            <Alert>
              <AlertDescription>Saved.</AlertDescription>
            </Alert>
          )}
          <form action={setDjFooterAction} className="flex flex-col gap-3">
            <Label>
              <input
                type="checkbox"
                name="showDjFooter"
                defaultChecked={branding.showDjFooter}
                className="size-4"
              />
              Show DJ footer
            </Label>
            <Button type="submit">Save</Button>
          </form>
          <Link href="/dj/account" className="text-sm text-muted-foreground hover:underline">
            Edit your business profile
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Display</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'display' && (
            <Alert>
              <AlertDescription>Saved.</AlertDescription>
            </Alert>
          )}
          <form action={setDisplayAction} className="flex flex-col gap-3">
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
            <Button type="submit" className="self-start">Save display settings</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>QR Code</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'logo' && (
            <Alert>
              <AlertDescription>Header logo saved.</AlertDescription>
            </Alert>
          )}
          {saved === 'qrlogo' && (
            <Alert>
              <AlertDescription>QR logo saved.</AlertDescription>
            </Alert>
          )}
          <img src={`/api/dj/${eventId}/qrcode?format=svg&code=${event.joinCode}`} alt="Event QR code" width={200} height={200} />
          <div className="flex gap-2">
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
            <form action={uploadQrLogoAction} className="flex items-center gap-2">
              <Input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="h-auto" />
              <Button type="submit" variant="outline">Upload QR logo</Button>
            </form>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Header logo</Label>
            {event.logoUrl && <img src={event.logoUrl} alt="Event logo" width={80} />}
            <form action={uploadLogoAction} className="flex items-center gap-2">
              <Input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="h-auto" />
              <Button type="submit" variant="outline">Upload header logo</Button>
            </form>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tables</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved === 'table' && (
            <Alert>
              <AlertDescription>Table added.</AlertDescription>
            </Alert>
          )}
          <ul className="flex flex-col gap-3">
            {tables.map((t) => (
              <li key={t.id} className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span>{t.label}</span>
                  {t.floorplanUrl ? (
                    <img src={t.floorplanUrl} alt={`${t.label} floorplan`} width={120} />
                  ) : (
                    <span className="text-muted-foreground">no map yet</span>
                  )}
                </div>
                <form action={uploadFloorplanAction} className="flex items-center gap-2">
                  <input type="hidden" name="tableId" value={t.id} />
                  <Input type="file" name="file" accept="image/*" required className="h-auto" />
                  <Button type="submit" variant="outline">Upload floorplan</Button>
                </form>
              </li>
            ))}
          </ul>
          <form action={addTableAction} className="flex items-center gap-2">
            <Input name="label" placeholder="Table label" required />
            <Button type="submit">Add table</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
