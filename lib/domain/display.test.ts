import { describe, it, expect } from 'vitest'
import { selectScene, parseDisplayCommand, type SceneInput } from './display'

const NOW = 1_000_000 * 40_000 // start of a 40 s rotation cycle
const iso = (offsetSeconds: number) => new Date(NOW + offsetSeconds * 1000).toISOString()

const base: SceneInput = {
  now: NOW,
  announcement: null,
  announcementUntil: null,
  session: null,
  pick: null,
  rotationScenes: ['welcome', 'now_playing'],
  seconds: { welcome: 20, now_playing: 20 },
  hasNowPlaying: true,
  ended: false,
}
const scene = (input: Partial<SceneInput>) => selectScene({ ...base, ...input })
const session = (status: string, extra: { revealedAt?: string; finishedAt?: string } = {}) => ({
  status,
  revealedAt: extra.revealedAt ?? null,
  finishedAt: extra.finishedAt ?? null,
})

describe('selectScene', () => {
  it('puts an unexpired announcement above trivia and the pick', () => {
    const live = { announcement: 'Cake', announcementUntil: iso(1), session: session('running'), pick: 'welcome' as const }
    expect(scene(live)).toBe('announcement')
    expect(scene({ ...live, announcementUntil: iso(0) })).toBe('trivia')
  })

  it('falls back to welcome once the event has ended', () => {
    const live = { announcement: 'Cake', announcementUntil: iso(1), session: session('running'), pick: 'standings' as const }
    expect(scene({ ...live, ended: true })).toBe('welcome')
  })

  it('shows trivia while a session runs, but not while it is only pending', () => {
    expect(scene({ session: session('running'), pick: 'welcome' })).toBe('trivia')
    expect(scene({ session: session('pending'), pick: 'now_playing' })).toBe('now_playing')
  })

  it('moves to standings 10 seconds after a reveal', () => {
    expect(scene({ session: session('revealed', { revealedAt: iso(-9) }) })).toBe('trivia')
    expect(scene({ session: session('revealed', { revealedAt: iso(-10) }) })).toBe('standings')
    expect(scene({ session: session('revealed') })).toBe('trivia')
  })

  it('keeps standings for 2 minutes after the session ends', () => {
    expect(scene({ session: session('finished', { finishedAt: iso(-119) }) })).toBe('standings')
    expect(scene({ session: session('finished', { finishedAt: iso(-120) }) })).toBe('welcome')
    expect(scene({ session: session('finished') })).toBe('welcome')
  })

  it("follows the DJ's pick, falling back when nothing is playing", () => {
    expect(scene({ pick: 'standings' })).toBe('standings')
    expect(scene({ pick: 'now_playing' })).toBe('now_playing')
    expect(scene({ pick: 'now_playing', hasNowPlaying: false })).toBe('welcome')
  })

  it('rotates on its own clock with per-scene durations', () => {
    const seconds = { welcome: 30, now_playing: 10 }
    expect([0, 29, 30, 39, 40].map((s) => scene({ now: NOW + s * 1000, seconds }))).toEqual([
      'welcome', 'welcome', 'now_playing', 'now_playing', 'welcome',
    ])
  })

  it('skips now playing when nothing is set', () => {
    expect(scene({ now: NOW + 25_000, hasNowPlaying: false })).toBe('welcome')
    expect(scene({ rotationScenes: ['now_playing'], hasNowPlaying: false })).toBe('welcome')
  })
})

describe('parseDisplayCommand', () => {
  it('accepts known commands and trims the announcement', () => {
    expect(parseDisplayCommand({ type: 'scene', scene: null })).toEqual({ type: 'scene', scene: null })
    expect(parseDisplayCommand({ type: 'announce', text: '  Cake  ' })).toEqual({ type: 'announce', text: 'Cake' })
  })

  it.each([
    null,
    { type: 'scene', scene: 'trivia' },
    { type: 'announce', text: '   ' },
    { type: 'play_request', requestId: 'nope' },
    { type: 'play_track', track: { title: 'x' } },
  ])('rejects %j', (raw) => {
    expect(parseDisplayCommand(raw)).toBeNull()
  })
})
