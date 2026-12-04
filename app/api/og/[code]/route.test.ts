import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sharp from 'sharp'
import { buildEventConfig, type EventRow } from '@/lib/domain/eventConfig'
import { cardHash, toCardFields } from '@/lib/domain/linkPreview'
import type { DjProfile } from '@/lib/domain/djProfile'

vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }))
vi.mock('@/lib/db/eventsByJoinCode', () => ({ getEventByJoinCode: vi.fn() }))
vi.mock('@/lib/og/card', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/og/card')>()
  return { ...actual, renderCard: vi.fn(actual.renderCard) }
})

const { GET } = await import('./route')
const { getEventByJoinCode } = await import('@/lib/db/eventsByJoinCode')
const { renderCard } = await import('@/lib/og/card')

const SUPABASE_URL = 'http://supabase.test'
const LOGO_URL = `${SUPABASE_URL}/storage/v1/object/public/event-logos/dj/logo.webp`

const DJ: DjProfile = { businessName: 'Night Shift', logoUrl: null, bookingUrl: null, instagramHandle: null }
const hash = (config: ReturnType<typeof event>) => cardHash(toCardFields(config, 'invite'))

function event(overrides: Partial<EventRow> = {}, dj: DjProfile | null = null) {
  return buildEventConfig({
    id: 'event-1',
    name: 'Sam & Alex',
    join_code: 'ABC123',
    event_join_codes: [{ code: 'ABC123' }],
    logo_url: LOGO_URL,
    dj_user_id: 'dj-1',
    spotify_queue_public: false,
    enabled_apps: [],
    subtitle: null,
    starts_at: '2027-06-12T23:30:00.000Z',
    timezone: 'America/New_York',
    ended_at: null,
    reopened: false,
    branding: {},
    ...overrides,
  }, dj)
}

async function get(version?: string) {
  const query = version ? `?v=${version}` : ''
  const res = await GET(new Request(`http://localhost/api/og/ABC123${query}`), {
    params: Promise.resolve({ code: 'ABC123' }),
  })
  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Type')).toBe('image/png')
  const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata()
  expect(meta).toMatchObject({ format: 'png', width: 1200, height: 630 })
  return res.headers.get('Cache-Control')
}

const lastCard = () => vi.mocked(renderCard).mock.lastCall![0]

describe('GET /api/og/[code]', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const webp = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#000' } }).webp().toBuffer()
    // Only the logo is stubbed; the renderer may fetch its own assets.
    const realFetch = globalThis.fetch
    fetchMock.mockReset().mockImplementation(async () => new Response(new Uint8Array(webp)))
    vi.stubGlobal('fetch', ((input, init) =>
      String(input).startsWith(SUPABASE_URL) ? fetchMock(input, init) : realFetch(input, init)) as typeof fetch)
    vi.mocked(getEventByJoinCode).mockReset().mockResolvedValue(event())
    vi.mocked(renderCard).mockClear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('draws logo, name, date and time, cached long when v matches', async () => {
    expect(await get(hash(event()))).toContain('immutable')
    expect(lastCard()).toMatchObject({
      title: 'Sam & Alex',
      detail: 'Saturday, June 12, 2027 · 7:30 PM',
      logo: { width: 640, height: 320 },
    })
  })

  it('caches briefly when v is outdated', async () => {
    expect(await get('old')).toBe('public, max-age=300')
  })

  it.each([
    ['unknown code', () => vi.mocked(getEventByJoinCode).mockResolvedValue(null)],
    ['lookup failure', () => vi.mocked(getEventByJoinCode).mockRejectedValue(new Error('db down'))],
    ['render failure', () => vi.mocked(renderCard).mockRejectedValueOnce(new Error('satori'))],
  ])('serves the generic card on %s', async (_, arrange) => {
    arrange()
    expect(await get(hash(event()))).toBe('public, max-age=60')
    expect(lastCard()).toEqual({ title: "You're invited" })
  })

  it('still returns a PNG when even the generic card cannot render', async () => {
    vi.mocked(renderCard).mockRejectedValue(new Error('satori'))
    expect(await get()).toBe('no-store')
    vi.mocked(renderCard).mockReset()
  })

  it.each([
    ['fetch error', () => fetchMock.mockRejectedValue(new Error('offline'))],
    ['404', () => fetchMock.mockImplementation(async () => new Response('', { status: 404 }))],
    ['not an image', () => fetchMock.mockImplementation(async () => new Response('nope'))],
    [
      'a URL outside event storage',
      () => vi.mocked(getEventByJoinCode).mockResolvedValue(event({ logo_url: 'http://169.254.169.254/x.png' })),
    ],
  ])('drops the logo and caches briefly on %s', async (_, arrange) => {
    arrange()
    const current = await vi.mocked(getEventByJoinCode)('ABC123')
    expect(await get(hash(current!))).toBe('public, max-age=60')
    expect(lastCard()).toMatchObject({ title: 'Sam & Alex', logo: null })
  })

  it('omits the logo without treating it as a failure when there is none', async () => {
    const noLogo = event({ logo_url: null })
    vi.mocked(getEventByJoinCode).mockResolvedValue(noLogo)
    expect(await get(hash(noLogo))).toContain('immutable')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('omits the date when there is no start time', async () => {
    vi.mocked(getEventByJoinCode).mockResolvedValue(event({ starts_at: null, timezone: null }))
    await get()
    expect(lastCard().detail).toBeNull()
  })

  it('draws the DJ line, and includes it in the version', async () => {
    const withDj = event({}, DJ)
    vi.mocked(getEventByJoinCode).mockResolvedValue(withDj)
    expect(await get(hash(withDj))).toContain('immutable')
    expect(lastCard().footer).toBe('Music by Night Shift')
    expect(await get(hash(event()))).toBe('public, max-age=300')
  })

  it('draws the recap card once the event ends, under a new version', async () => {
    const ended = event({ ended_at: '2027-06-13T03:00:00.000Z' }, DJ)
    vi.mocked(getEventByJoinCode).mockResolvedValue(ended)
    expect(await get(cardHash(toCardFields(ended, 'recap')))).toContain('immutable')
    expect(lastCard()).toMatchObject({ detail: 'Saturday, June 12, 2027 · Recap', footer: 'Music by Night Shift' })
    expect(await get(hash(ended))).toBe('public, max-age=300')
  })

  it('draws only logo and name for a private recap', async () => {
    const hidden = event({ ended_at: '2027-06-13T03:00:00.000Z', branding: { keepRecapPrivate: true } }, DJ)
    vi.mocked(getEventByJoinCode).mockResolvedValue(hidden)
    await get()
    expect(lastCard()).toMatchObject({ title: 'Sam & Alex', logo: { width: 640 } })
    expect(lastCard().detail).toBeFalsy()
    expect(lastCard().footer).toBeFalsy()
  })

  it('has no DJ line when the footer is hidden', async () => {
    vi.mocked(getEventByJoinCode).mockResolvedValue(event({ branding: { showDjFooter: false } }, DJ))
    await get()
    expect(lastCard().footer).toBeNull()
  })
})
