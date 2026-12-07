import { GuestPage } from '@/components/GuestPage'
import { DjFooter } from '@/components/DjFooter'
import { YourNightCard } from '@/components/yourNight/YourNightCard'
import { Leaderboard } from '@/components/Leaderboard'
import { loadRecap } from '@/lib/db/recap'
import type { EventConfig } from '@/lib/domain/eventConfig'
import { formatEventDate } from '@/lib/domain/linkPreview'
import { showsRequesterNames } from '@/lib/domain/requester'
import { RecapHeader } from './RecapHeader'
import { RecapSection, Song } from './RecapSections'

// Shared by the public and private recap. Render it only once the viewer may see it.
export async function EventRecap({ event, recapSlug }: { event: EventConfig; recapSlug?: string }) {
  const { standings, played, mostVoted } = await loadRecap(event.id, showsRequesterNames(event.branding, 'ended'))
  const date = formatEventDate(event.startsAt, event.timezone)

  return (
    <GuestPage>
      <RecapHeader event={event}>{date && <p className="text-muted-foreground">{date}</p>}</RecapHeader>
      <YourNightCard
        eventId={event.id}
        eventCode={event.originalJoinCode}
        joinCode={event.joinCode}
        recapSlug={recapSlug}
      />
      {standings.length > 0 && (
        <RecapSection title="Final trivia standings">
          <Leaderboard rows={standings} />
        </RecapSection>
      )}
      {mostVoted && (
        <RecapSection title="Most-voted request">
          <Song {...mostVoted} />
          <p className="text-sm text-muted-foreground">
            {mostVoted.voteCount} {mostVoted.voteCount === 1 ? 'vote' : 'votes'}
          </p>
        </RecapSection>
      )}
      {played.length > 0 && (
        <RecapSection title="Requested songs played">
          <ul className="flex flex-col gap-3">
            {played.map((song, index) => (
              <li key={index}>
                <Song {...song} />
              </li>
            ))}
          </ul>
        </RecapSection>
      )}
      <DjFooter footer={event.djFooter} />
    </GuestPage>
  )
}
