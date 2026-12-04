import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/db/events', () => ({
  getEventById: vi.fn(async () => ({
    id: 'event-1',
    name: 'Test Event',
    joinCode: 'ABC123',
    djUserId: 'dj-1',
    logoUrl: null,
    qrLogoUrl: null,
    subtitle: null,
    startsAt: null,
    timezone: null,
    endedAt: null,
    reopened: false,
  })),
}))

vi.mock('@/lib/supabase/serverClient', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'dj-1' } } })) },
  })),
}))

vi.mock('@/lib/domain/qrcode', () => ({
  buildQrSvg: vi.fn(async () => '<svg></svg>'),
  buildQrPng: vi.fn(async () => Buffer.from('fake-png')),
}))

const { GET } = await import('./route')
const { getEventById } = await import('@/lib/db/events')
const { buildQrSvg } = await import('@/lib/domain/qrcode')

function makeRequest(format: string) {
  return new Request(`http://localhost/api/dj/event-1/qrcode?format=${format}`)
}

describe('GET /api/dj/[eventId]/qrcode', () => {
  it('sets Cache-Control: no-store on the svg response so a logo upload is never served stale', async () => {
    const res = await GET(makeRequest('svg'), { params: Promise.resolve({ eventId: 'event-1' }) })
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('sets Cache-Control: no-store on the png response so a logo upload is never served stale', async () => {
    const res = await GET(makeRequest('png'), { params: Promise.resolve({ eventId: 'event-1' }) })
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('prefers the QR-specific logo over the event header logo when both are set', async () => {
    vi.mocked(getEventById).mockResolvedValueOnce({
      id: 'event-1',
      name: 'Test Event',
      joinCode: 'ABC123',
      djUserId: 'dj-1',
      logoUrl: 'https://example.test/header-logo.png',
      qrLogoUrl: 'https://example.test/qr-logo.png',
      subtitle: null,
      startsAt: null,
      timezone: null,
      endedAt: null,
      reopened: false,
    })

    await GET(makeRequest('svg'), { params: Promise.resolve({ eventId: 'event-1' }) })

    expect(buildQrSvg).toHaveBeenCalledWith(
      expect.any(String),
      'https://example.test/qr-logo.png'
    )
  })

  it('falls back to the event header logo when no QR-specific logo is set', async () => {
    vi.mocked(getEventById).mockResolvedValueOnce({
      id: 'event-1',
      name: 'Test Event',
      joinCode: 'ABC123',
      djUserId: 'dj-1',
      logoUrl: 'https://example.test/header-logo.png',
      qrLogoUrl: null,
      subtitle: null,
      startsAt: null,
      timezone: null,
      endedAt: null,
      reopened: false,
    })

    await GET(makeRequest('svg'), { params: Promise.resolve({ eventId: 'event-1' }) })

    expect(buildQrSvg).toHaveBeenCalledWith(
      expect.any(String),
      'https://example.test/header-logo.png'
    )
  })
})
