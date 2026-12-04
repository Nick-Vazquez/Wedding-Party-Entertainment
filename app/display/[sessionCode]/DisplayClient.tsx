'use client'

import { DjFooter } from '@/components/DjFooter'
import { Button } from '@/components/ui/button'
import { selectScene } from '@/lib/domain/display'
import type { DisplaySnapshot } from '@/lib/db/displaySnapshot'
import { useDisplaySnapshot } from './useDisplaySnapshot'
import { useKioskMode } from './useKioskMode'
import { AnnouncementScene, NowPlayingScene, StandingsScene, TriviaScene, WelcomeScene } from './scenes'

export default function DisplayClient({ code, initial }: { code: string; initial: DisplaySnapshot | null }) {
  const { snapshot, now } = useDisplaySnapshot(code, initial)
  const { idle, fullscreen } = useKioskMode()

  if (!snapshot) return <main className="h-screen bg-background" />

  const { branding, state, nowPlaying } = snapshot
  const scene = selectScene({
    now,
    announcement: state.announcement,
    announcementUntil: state.announcementUntil,
    session: snapshot.session,
    pick: state.scene,
    rotationScenes: branding.rotationScenes,
    seconds: { welcome: branding.welcomeSeconds, now_playing: branding.nowPlayingSeconds },
    hasNowPlaying: nowPlaying.current !== null,
    ended: snapshot.event.ended,
  })

  return (
    <>
      {/* pb-12 clears the fixed footer. */}
      <main className={`h-screen overflow-hidden bg-background p-12 ${idle ? 'cursor-none' : ''}`}>
        {/* Welcome and now playing stay mounted so their images survive a network drop. */}
        <section className="h-full" hidden={scene !== 'welcome'}>
          <WelcomeScene event={snapshot.event} />
        </section>
        <section className="h-full" hidden={scene !== 'now_playing'}>
          <NowPlayingScene {...nowPlaying} />
        </section>
        {scene === 'announcement' && <AnnouncementScene text={state.announcement!} />}
        {scene === 'trivia' && <TriviaScene question={snapshot.question} tally={snapshot.tally} />}
        {scene === 'standings' && <StandingsScene rows={snapshot.leaderboard} />}
      </main>
      {!fullscreen && !idle && (
        <Button
          variant="outline"
          className="fixed top-4 right-4"
          onClick={() => document.documentElement.requestFullscreen().catch(() => {})}
        >
          Full screen
        </Button>
      )}
      <DjFooter footer={snapshot.djFooter} variant="display" />
    </>
  )
}
