import { createClient } from '@/lib/supabase/serverClient'
import { createEvent, listEventsForDj } from '@/lib/db/events'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'

export const instant = false

async function createEventAction(formData: FormData) {
  'use server'
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const name = String(formData.get('name') ?? '')
  await createEvent(name, userData.user.id)
  redirect('/dj?created=1')
}

const spotifyErrorReasons: Record<string, string> = {
  missing_params: 'Spotify did not return an authorization code. Try connecting again.',
  exchange_failed: "Spotify rejected the connection request. Try again, or reconnect if it keeps failing.",
  bad_state: "That Spotify sign-in link expired or didn't match. Start again from this page.",
}

export default async function DjDashboard({
  searchParams,
}: {
  searchParams: Promise<{ spotify?: string; reason?: string; created?: string }>
}) {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const events = await listEventsForDj(userData.user.id)
  // The OAuth callback's only feedback channel is /dj?spotify=connected|error.
  const { spotify, reason, created } = await searchParams

  return (
    <main className="flex flex-col gap-6 p-4">
      <Link href="/dj/account" className="self-start text-sm text-muted-foreground hover:underline">
        Business profile
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-lg font-semibold">Spotify</h1>
        {spotify === 'connected' && (
          <Alert>
            <AlertDescription>Spotify connected.</AlertDescription>
          </Alert>
        )}
        {spotify === 'error' && (
          <Alert variant="destructive">
            <AlertDescription>
              {spotifyErrorReasons[reason ?? ''] ?? "Couldn't connect Spotify. Try again."}
            </AlertDescription>
          </Alert>
        )}
        <p>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a Link prefetch could run this GET handler and overwrite the OAuth state cookie */}
          <a href="/dj/spotify/connect">Connect Spotify</a>
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="text-lg font-semibold">Your events</h1>
        {created === '1' && (
          <Alert>
            <AlertDescription>Event created.</AlertDescription>
          </Alert>
        )}
        <form action={createEventAction} className="flex items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Event name</Label>
            <Input id="name" name="name" placeholder="Event name" required />
          </div>
          <Button type="submit">Create event</Button>
        </form>
        <div className="flex flex-col gap-2">
          {events.map((e) => (
            <Card key={e.id} className="p-3">
              <Link href={`/dj/${e.id}`}>{e.name}</Link> — code {e.joinCode}
            </Card>
          ))}
        </div>
      </div>
    </main>
  )
}
