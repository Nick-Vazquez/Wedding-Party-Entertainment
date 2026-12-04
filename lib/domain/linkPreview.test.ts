import { describe, it, expect } from 'vitest'
import { cardHash, cardVariant, toCardFields, formatEventDate, formatEventTime, previewDescription, type CardFields } from './linkPreview'

const fields: CardFields = {
  variant: 'invite',
  name: 'Sam & Alex',
  logoUrl: 'https://example.test/logo.png',
  startsAt: '2027-06-12T23:30:00.000Z',
  timezone: 'America/New_York',
  djName: 'Night Shift',
}

describe('cardHash', () => {
  it('is stable and ignores fields that are not on the card', () => {
    const extra = { ...fields, subtitle: 'ignored' }
    expect(cardHash(extra)).toBe(cardHash(fields))
    expect(cardHash(fields)).toMatch(/^[0-9a-f]{12}$/)
  })

  it.each([
    ['variant', 'recap'],
    ['name', 'Other'],
    ['logoUrl', null],
    ['startsAt', '2027-06-13T23:30:00.000Z'],
    ['timezone', 'Europe/London'],
    ['djName', null],
  ] as const)('changes with %s', (key, value) => {
    expect(cardHash({ ...fields, [key]: value })).not.toBe(cardHash(fields))
  })
})

describe('toCardFields', () => {
  const { djName, variant, ...event } = fields

  it('takes the DJ name from the footer, which is null when hidden', () => {
    const djFooter = { name: djName!, logoUrl: null, href: null }
    expect(toCardFields({ ...event, djFooter }, variant)).toEqual(fields)
    expect(toCardFields({ ...event, djFooter: null }, variant).djName).toBeNull()
  })

  it('keeps only logo and name on the names card', () => {
    const djFooter = { name: djName!, logoUrl: null, href: null }
    expect(toCardFields({ ...event, djFooter }, 'names')).toEqual({
      variant: 'names', name: fields.name, logoUrl: fields.logoUrl, startsAt: null, timezone: null, djName: null,
    })
  })

  it('picks the variant from phase and privacy', () => {
    expect(cardVariant('live', true)).toBe('invite')
    expect(cardVariant('ended', false)).toBe('recap')
    expect(cardVariant('ended', true)).toBe('names')
  })
})

describe('date and time formatting', () => {
  it("uses the event's timezone, including across a date boundary", () => {
    const instant = '2027-06-13T02:00:00.000Z'
    expect(formatEventDate(instant, 'America/New_York')).toBe('Saturday, June 12, 2027')
    expect(formatEventTime(instant, 'America/New_York')).toBe('10:00 PM')
    expect(formatEventDate(instant, 'Europe/London')).toBe('Sunday, June 13, 2027')
  })

  it('returns null without a usable start time', () => {
    expect(formatEventDate(null, null)).toBeNull()
    expect(formatEventTime(fields.startsAt, 'Not/AZone')).toBeNull()
    expect(formatEventDate('garbage', 'UTC')).toBeNull()
  })
})

describe('previewDescription', () => {
  const base = { startsAt: fields.startsAt, timezone: fields.timezone }

  it('joins subtitle and date, omitting whichever is missing', () => {
    expect(previewDescription({ ...base, subtitle: 'Our wedding' })).toBe('Our wedding · Saturday, June 12, 2027')
    expect(previewDescription({ ...base, subtitle: null })).toBe('Saturday, June 12, 2027')
    expect(previewDescription({ subtitle: 'Our wedding', startsAt: null, timezone: null })).toBe('Our wedding')
    expect(previewDescription({ subtitle: '  ', startsAt: null, timezone: null })).toBeNull()
  })
})
