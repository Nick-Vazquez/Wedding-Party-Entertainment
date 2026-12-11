import { describe, it, expect } from 'vitest'
import { buildUpsertRow } from './merge'
import type { WaitlistInput } from './schema'

const now = new Date('2026-12-10T12:00:00Z')
const v3 = { captcha: 'v3' as const, score: 0.9 }
const input = (o: Partial<WaitlistInput> = {}): WaitlistInput => ({
  email: 'a@b.co',
  name: 'DJ A',
  eventTypes: [],
  djSoftware: [],
  ...o,
})

describe('buildUpsertRow', () => {
  it('maps a new signup to snake_case columns', () => {
    const row = buildUpsertRow(
      input({ eventsPerYear: '11-25', eventTypes: ['wedding'], djSoftware: ['serato'] }),
      null,
      v3,
      now,
    )
    expect(row).toEqual({
      email: 'a@b.co',
      name: 'DJ A',
      events_per_year: '11-25',
      event_types: ['wedding'],
      dj_software: ['serato'],
      captcha: 'v3',
      captcha_score: 0.9,
      updated_at: '2026-12-10T12:00:00.000Z',
    })
  })

  const existing = { events_per_year: '1-10', event_types: ['club'], dj_software: ['djay'] }

  it('keeps existing optional values when re-signup omits them', () => {
    const row = buildUpsertRow(input({ name: 'New Name' }), existing, v3, now)
    expect(row.events_per_year).toBe('1-10')
    expect(row.event_types).toEqual(['club'])
    expect(row.dj_software).toEqual(['djay'])
    expect(row.name).toBe('New Name')
  })

  it('replaces existing values when provided', () => {
    const row = buildUpsertRow(
      input({ eventsPerYear: '50+', eventTypes: ['school'], djSoftware: ['traktor'] }),
      existing,
      v3,
      now,
    )
    expect(row.events_per_year).toBe('50+')
    expect(row.event_types).toEqual(['school'])
    expect(row.dj_software).toEqual(['traktor'])
  })

  it('never includes approved_at or created_at', () => {
    const row = buildUpsertRow(input(), existing, v3, now)
    expect(row).not.toHaveProperty('approved_at')
    expect(row).not.toHaveProperty('created_at')
  })

  it('stores null score for v2', () => {
    const row = buildUpsertRow(input(), null, { captcha: 'v2', score: null }, now)
    expect(row.captcha).toBe('v2')
    expect(row.captcha_score).toBeNull()
  })
})
