import { describe, it, expect } from 'vitest'
import { buildDjFooter, parseBookingUrl, parseInstagramHandle, type DjProfile } from './djProfile'

const profile: DjProfile = {
  businessName: 'Night Shift',
  logoUrl: 'https://example.test/dj.png',
  bookingUrl: 'https://nightshift.test/book',
  instagramHandle: 'night.shift_dj',
}

describe('buildDjFooter', () => {
  it('links to the booking URL first', () => {
    expect(buildDjFooter(profile, true)).toEqual({
      name: 'Night Shift',
      logoUrl: 'https://example.test/dj.png',
      href: 'https://nightshift.test/book',
    })
  })

  it('falls back to Instagram, then to no link', () => {
    expect(buildDjFooter({ ...profile, bookingUrl: null }, true)?.href).toBe(
      'https://www.instagram.com/night.shift_dj/'
    )
    expect(buildDjFooter({ ...profile, bookingUrl: null, instagramHandle: null }, true)?.href).toBeNull()
  })

  it.each([
    ['no profile', null, true],
    ['null name', { ...profile, businessName: null }, true],
    ['blank name', { ...profile, businessName: '  ' }, true],
    ['toggle off', profile, false],
  ] as const)('is null with %s', (_, input, show) => {
    expect(buildDjFooter(input, show)).toBeNull()
  })

  it('never links to a stored value that fails validation', () => {
    const bad = { ...profile, bookingUrl: 'javascript:alert(1)', instagramHandle: '../evil' }
    expect(buildDjFooter(bad, true)?.href).toBeNull()
  })
})

describe('parseBookingUrl', () => {
  it('accepts http and https, and blank as unset', () => {
    expect(parseBookingUrl(' https://a.test/x ')).toBe('https://a.test/x')
    expect(parseBookingUrl('http://a.test')).toBe('http://a.test/')
    expect(parseBookingUrl('  ')).toBeNull()
  })

  it.each(['javascript:alert(1)', 'data:text/html,x', 'mailto:a@b.test', 'ftp://a.test', 'a.test/book'])(
    'rejects %s',
    (input) => {
      expect(parseBookingUrl(input)).toBeUndefined()
    }
  )
})

describe('parseInstagramHandle', () => {
  it('strips a leading @, and treats blank as unset', () => {
    expect(parseInstagramHandle(' @night.shift_9 ')).toBe('night.shift_9')
    expect(parseInstagramHandle('')).toBeNull()
    expect(parseInstagramHandle('@')).toBeNull()
  })

  it.each(['has space', 'a/b', '@@double', '.lead', 'trail.', 'two..dots', 'x'.repeat(31)])('rejects %s', (input) => {
    expect(parseInstagramHandle(input)).toBeUndefined()
  })
})
