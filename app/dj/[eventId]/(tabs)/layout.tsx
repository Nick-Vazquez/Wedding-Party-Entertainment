import Link from 'next/link'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getEnabledApps } from '@/lib/db/eventApps'
import { DjEventTabNav } from '@/components/DjEventTabNav'
import { hasPendingChanges } from '@/lib/db/questionnaireApply'
import EndEventControl from './EndEventControl'

export default async function DjEventTabsLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ eventId: string }>
}) {
  const { eventId } = await params
  const { supabase, event } = await requireDjOwnedEvent(eventId)
  const [enabledApps, planningDot] = await Promise.all([getEnabledApps(eventId), hasPendingChanges(supabase, eventId)])

  const tabs = [
    { key: 'settings', label: 'Settings', href: `/dj/${eventId}/settings` },
    { key: 'live', label: 'Live', href: `/dj/${eventId}/live` },
    { key: 'guests', label: 'Guests', href: `/dj/${eventId}/guests` },
    { key: 'planning', label: 'Planning', href: `/dj/${eventId}/planning`, dot: planningDot },
    ...(enabledApps.includes('trivia') ? [{ key: 'trivia', label: 'Trivia', href: `/dj/${eventId}/trivia` }] : []),
    ...(enabledApps.includes('song_requests') ? [{ key: 'song-requests', label: 'Song Requests', href: `/dj/${eventId}/song-requests` }] : []),
    { key: 'export', label: 'Export', href: `/dj/${eventId}/export` },
  ]

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <div className="flex flex-col gap-1">
        <Link href="/dj" className="text-sm text-muted-foreground hover:underline">
          ← Back to events
        </Link>
        <h1 className="text-xl font-semibold">
          {event.name} <span className="text-muted-foreground">({event.joinCode})</span>
        </h1>
        <EndEventControl eventId={eventId} />
      </div>
      <DjEventTabNav tabs={tabs} />
      {children}
    </div>
  )
}
