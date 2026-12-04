import { describe, it, expect } from 'vitest'
import { isValidTimeZone, parseEventStart, utcToZoned, zonedToUtc, formatCountdown, formatEventStart } from './eventTime'

const NY = 'America/New_York'

describe('zonedToUtc / utcToZoned', () => {
  // US DST 2026: starts 8 Mar 02:00, ends 1 Nov 02:00.
  it.each([
    ['2026-03-07', '19:00', '2026-03-08T00:00:00.000Z'],
    ['2026-03-08', '19:00', '2026-03-08T23:00:00.000Z'],
    ['2026-10-31', '19:00', '2026-10-31T23:00:00.000Z'],
    ['2026-11-01', '19:00', '2026-11-02T00:00:00.000Z'],
  ])('round-trips %s %s across a DST change', (date, time, iso) => {
    expect(zonedToUtc(date, time, NY)).toBe(iso)
    expect(utcToZoned(iso, NY)).toEqual({ date, time })
  })

  it('shifts a skipped local time forward', () => {
    expect(zonedToUtc('2026-03-08', '02:30', NY)).toBe('2026-03-08T07:30:00.000Z') // 03:30 EDT
  })

  it('takes the earlier instant for a repeated local time', () => {
    expect(zonedToUtc('2026-11-01', '01:30', NY)).toBe('2026-11-01T05:30:00.000Z') // EDT
  })

  it('handles zones ahead of UTC, half-hour offsets and midnight', () => {
    expect(zonedToUtc('2026-01-01', '00:00', 'Asia/Kolkata')).toBe('2025-12-31T18:30:00.000Z')
    expect(utcToZoned('2025-12-31T18:30:00+00:00', 'Asia/Kolkata')).toEqual({ date: '2026-01-01', time: '00:00' })
  })
})

describe('isValidTimeZone', () => {
  it.each(['UTC', NY, 'Europe/London'])('accepts %s', (tz) => {
    expect(isValidTimeZone(tz)).toBe(true)
  })

  it.each(['', 'Mars/Olympus', '+01:00', 'not a zone'])('rejects %j', (tz) => {
    expect(isValidTimeZone(tz)).toBe(false)
  })
})

describe('parseEventStart', () => {
  it('returns nulls when date and time are blank, ignoring the prefilled zone', () => {
    expect(parseEventStart({ date: '', time: '', timezone: NY })).toEqual({ startsAt: null, timezone: null })
  })

  it('converts a complete input', () => {
    expect(parseEventStart({ date: '2026-06-01', time: '19:00', timezone: NY })).toEqual({
      startsAt: '2026-06-01T23:00:00.000Z',
      timezone: NY,
    })
  })

  it.each([
    [{ date: '2026-06-01', time: '', timezone: NY }, /both/],
    [{ date: '', time: '19:00', timezone: NY }, /both/],
    [{ date: '2026-06-01', time: '19:00', timezone: 'Mars/Olympus' }, /timezone/],
    [{ date: '2026-06-01', time: '19:00', timezone: '' }, /timezone/],
    [{ date: '2026-02-30', time: '19:00', timezone: NY }, /date or time/],
    [{ date: '2026-06-01', time: '25:00', timezone: NY }, /date or time/],
  ])('rejects %j', (input, message) => {
    expect(() => parseEventStart(input)).toThrow(message)
  })
})

describe('pre-event formatting', () => {
  it('shows the start in the event timezone', () => {
    const text = formatEventStart('2026-06-01T23:00:00Z', 'America/New_York')
    expect(text).toContain('Monday, June 1, 2026')
    expect(text).toContain('7:00')
  })

  it('counts down, dropping days once under one and never going negative', () => {
    expect(formatCountdown(((2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000) + 999)).toBe('2d 3h 4m 5s')
    expect(formatCountdown(61_000)).toBe('0h 1m 1s')
    expect(formatCountdown(-5)).toBe('0h 0m 0s')
  })
})
