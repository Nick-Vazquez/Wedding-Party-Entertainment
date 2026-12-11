import { describe, it, expect } from 'vitest'
import { waitlistSchema, parseWaitlistForm } from './schema'

describe('waitlistSchema', () => {
  it('parses minimal input with defaults', () => {
    const r = waitlistSchema.safeParse({ email: 'a@b.com', name: 'Ann' })
    expect(r.success).toBe(true)
    if (r.success) {
      expect(r.data.eventTypes).toEqual([])
      expect(r.data.djSoftware).toEqual([])
      expect(r.data.eventsPerYear).toBeUndefined()
    }
  })

  it('normalizes email', () => {
    const r = waitlistSchema.safeParse({ email: '  Foo@Example.COM ', name: 'Ann' })
    expect(r.success && r.data.email).toBe('foo@example.com')
  })

  it('rejects invalid email', () => {
    const r = parseWaitlistForm(form({ email: 'nope', name: 'Ann' }))
    expect(!r.ok && r.fieldErrors.email?.length).toBeGreaterThan(0)
  })

  it('rejects blank name', () => {
    const r = parseWaitlistForm(form({ email: 'a@b.com', name: '   ' }))
    expect(!r.ok && r.fieldErrors.name?.length).toBeGreaterThan(0)
  })

  it('rejects unknown eventsPerYear', () => {
    expect(
      waitlistSchema.safeParse({ email: 'a@b.com', name: 'A', eventsPerYear: '5' }).success,
    ).toBe(false)
  })

  it('rejects unknown option keys', () => {
    expect(
      waitlistSchema.safeParse({ email: 'a@b.com', name: 'A', eventTypes: ['nope'] }).success,
    ).toBe(false)
    expect(
      waitlistSchema.safeParse({ email: 'a@b.com', name: 'A', djSoftware: ['nope'] }).success,
    ).toBe(false)
  })

  it('dedupes keys', () => {
    const r = waitlistSchema.safeParse({
      email: 'a@b.com',
      name: 'A',
      eventTypes: ['wedding', 'club', 'wedding'],
    })
    expect(r.success && r.data.eventTypes).toEqual(['wedding', 'club'])
  })
})

function form(fields: Record<string, string | string[]>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) {
    for (const item of Array.isArray(v) ? v : [v]) fd.append(k, item)
  }
  return fd
}

describe('waitlistSchema length bounds', () => {
  it('rejects over-long email and name, accepts the limits', () => {
    const email = `${'a'.repeat(242)}@example.com` // 254 chars
    expect(email.length).toBe(254)
    expect(waitlistSchema.safeParse({ email, name: 'n'.repeat(120) }).success).toBe(true)
    expect(waitlistSchema.safeParse({ email: 'a' + email, name: 'x' }).success).toBe(false)
    expect(waitlistSchema.safeParse({ email: 'a@b.co', name: 'n'.repeat(121) }).success).toBe(false)
  })
})

describe('parseWaitlistForm', () => {
  it('reads multi-value fields and treats empty eventsPerYear as undefined', () => {
    const r = parseWaitlistForm(
      form({
        email: 'a@b.com',
        name: 'Ann',
        eventsPerYear: '',
        eventTypes: ['wedding', 'corporate'],
        djSoftware: ['serato', 'djay'],
      }),
    )
    expect(r).toEqual({
      ok: true,
      data: {
        email: 'a@b.com',
        name: 'Ann',
        eventsPerYear: undefined,
        eventTypes: ['wedding', 'corporate'],
        djSoftware: ['serato', 'djay'],
      },
    })
  })

  it('accepts a valid eventsPerYear', () => {
    const r = parseWaitlistForm(form({ email: 'a@b.com', name: 'Ann', eventsPerYear: '26-50' }))
    expect(r.ok && r.data.eventsPerYear).toBe('26-50')
  })
})
