import { z } from 'zod'
import { isTrack, type Track } from './musicCatalog'
import type { RotationScene } from './branding'

export const PICKABLE_SCENES = ['welcome', 'now_playing', 'standings'] as const
export type PickableScene = (typeof PICKABLE_SCENES)[number]
export type Scene = PickableScene | 'announcement' | 'trivia'
export type NowPlayingSourceName = 'manual' | 'spotify'

export const STANDINGS_AFTER_REVEAL_MS = 10_000
export const STANDINGS_AFTER_FINISH_MS = 120_000
export const MAX_ANNOUNCEMENT_LENGTH = 120

export type SceneInput = {
  now: number
  announcement: string | null
  announcementUntil: string | null
  session: { status: string; revealedAt: string | null; finishedAt: string | null } | null
  pick: PickableScene | null // null rotates
  rotationScenes: readonly RotationScene[]
  seconds: Record<RotationScene, number>
  hasNowPlaying: boolean
  ended: boolean
}

// Rotation is derived from the clock, so it needs no state and keeps going offline.
export function selectScene(input: SceneInput): Scene {
  const { now, session, pick, hasNowPlaying } = input

  if (input.ended) return 'welcome'

  if (input.announcement && input.announcementUntil && Date.parse(input.announcementUntil) > now) {
    return 'announcement'
  }

  if (session?.status === 'running') return 'trivia'
  if (session?.status === 'revealed') {
    const settled = session.revealedAt && now - Date.parse(session.revealedAt) >= STANDINGS_AFTER_REVEAL_MS
    return settled ? 'standings' : 'trivia'
  }
  if (session?.status === 'finished' && session.finishedAt) {
    if (now - Date.parse(session.finishedAt) < STANDINGS_AFTER_FINISH_MS) return 'standings'
  }

  if (pick) return pick === 'now_playing' && !hasNowPlaying ? 'welcome' : pick

  const scenes = input.rotationScenes.filter((s) => s !== 'now_playing' || hasNowPlaying)
  const total = scenes.reduce((sum, s) => sum + input.seconds[s] * 1000, 0)
  let position = now % total
  for (const s of scenes) {
    position -= input.seconds[s] * 1000
    if (position < 0) return s
  }
  return 'welcome'
}

const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('scene'), scene: z.enum(PICKABLE_SCENES).nullable() }),
  z.object({ type: z.literal('announce'), text: z.string().trim().min(1).max(MAX_ANNOUNCEMENT_LENGTH) }),
  z.object({ type: z.literal('clear_announcement') }),
  z.object({ type: z.literal('source'), source: z.enum(['manual', 'spotify']) }),
  z.object({ type: z.literal('play_request'), requestId: z.uuid() }),
  z.object({ type: z.literal('play_track'), track: z.custom<Track>(isTrack) }),
  z.object({ type: z.literal('clear_track') }),
])

export type DisplayCommand = z.infer<typeof commandSchema>

export function parseDisplayCommand(raw: unknown): DisplayCommand | null {
  const result = commandSchema.safeParse(raw)
  return result.success ? result.data : null
}
