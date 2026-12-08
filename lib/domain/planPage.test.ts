import { describe, expect, it } from 'vitest'
import { toPlanPage, type PlanSource } from './planPage'

const src = (over: Partial<PlanSource> = {}): PlanSource => ({
  eventName: 'Sam & Alex',
  startsAt: '2027-06-13T02:30:00Z',
  timezone: 'America/New_York',
  djFooter: { businessName: 'Night Shift', logoUrl: null, bookingUrl: 'javascript:alert(1)', instagramHandle: 'night.shift' },
  title: 'Plan your music',
  intro: 'Hi',
  questions: [],
  answers: {},
  submitted: false,
  locked: true,
  ...over,
})

describe('toPlanPage', () => {
  it('renders the local date only, never the time', () => {
    const page = toPlanPage(src())
    expect(page.eventDate).toBe('Saturday, June 12, 2027')
    expect(JSON.stringify(page)).not.toMatch(/10:30|02:30/)
    expect(page).not.toHaveProperty('startsAt')
    expect(page).not.toHaveProperty('timezone')
  })

  it('has no date without a start, a zone, or with a bad one', () => {
    expect(toPlanPage(src({ startsAt: null })).eventDate).toBeNull()
    expect(toPlanPage(src({ timezone: null })).eventDate).toBeNull()
    expect(toPlanPage(src({ timezone: 'Not/AZone' })).eventDate).toBeNull()
    expect(toPlanPage(src({ startsAt: 'garbage' })).eventDate).toBeNull()
  })

  it('re-validates footer links and keeps the flags', () => {
    const page = toPlanPage(src())
    expect(page.djFooter).toEqual({ name: 'Night Shift', logoUrl: null, href: 'https://www.instagram.com/night.shift/' })
    expect(toPlanPage(src({ djFooter: null })).djFooter).toBeNull()
    expect(page.locked).toBe(true)
    expect(page.submitted).toBe(false)
  })
})
