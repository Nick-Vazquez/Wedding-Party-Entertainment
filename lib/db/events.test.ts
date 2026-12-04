import { describe, it, expect, vi, beforeEach } from 'vitest'

const single = vi.fn()
vi.mock('@/lib/supabase/serverClient', () => ({
  createClient: async () => ({ from: () => ({ insert: () => ({ select: () => ({ single }) }) }) }),
}))

const { createEvent } = await import('./events')

const collision = { data: null, error: { code: '23505' } }

describe('createEvent', () => {
  beforeEach(() => single.mockReset())

  it('draws another code after a collision', async () => {
    single.mockResolvedValueOnce(collision).mockResolvedValue({ data: { id: 'e1', join_code: 'ABC234' }, error: null })
    await expect(createEvent('Night', 'dj1')).resolves.toEqual({ id: 'e1', joinCode: 'ABC234' })
    expect(single).toHaveBeenCalledTimes(2)
  })

  it('gives up after five collisions', async () => {
    single.mockResolvedValue(collision)
    await expect(createEvent('Night', 'dj1')).rejects.toEqual(collision.error)
    expect(single).toHaveBeenCalledTimes(5)
  })
})
