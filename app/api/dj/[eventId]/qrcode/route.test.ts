import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/db/events', () => ({
  getEventById: vi.fn(async () => ({
    id: 'event-1',
    name: 'Test Event',
    joinCode: 'ABC123',
    djUserId: 'dj-1',
    logoUrl: null,
  })),
}))

vi.mock('@/lib/supabase/serverClient', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'dj-1' } } })) },
  })),
}))

const { GET } = await import('./route')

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
})
