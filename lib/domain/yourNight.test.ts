import { describe, expect, it } from 'vitest'
import {
  buildYourNight,
  requestsSection,
  seatingSection,
  triviaSection,
  type NightIdentity,
  type NightRequest,
} from './yourNight'

const table = { id: 't7', label: 'Table 7' }
const guest: NightIdentity = { guestId: 'g1', voterId: 'v1', table }
const anonymous: NightIdentity = { guestId: null, voterId: 'v1', table: null }

const request = (id: string, patch: Partial<NightRequest> = {}): NightRequest => ({
  id,
  status: 'pending',
  requestedAt: `2026-01-01T00:00:0${id}Z`,
  requesterGuestId: null,
  requesterVoterId: null,
  voterIds: [],
  ...patch,
})
const mine = { requesterVoterId: 'v1' }

const findHref = '/find/ABC'

describe('seatingSection', () => {
  it('links to the finder only while live', () => {
    expect(seatingSection(guest, 'live', { findHref })).toEqual([
      { text: 'Table 7', link: { href: findHref, label: 'Find it' } },
    ])
    expect(seatingSection(guest, 'ended', { findHref })).toEqual([{ text: 'Table 7' }])
  })

  it('has no line without a table', () => {
    expect(seatingSection(anonymous, 'live', { findHref })).toEqual([])
  })
})

describe('triviaSection', () => {
  const data = { running: true, standings: [{ tableId: 't7', rank: 2 }] }

  it("shows the table's rank while a session runs, then the final one", () => {
    expect(triviaSection(guest, 'live', data)).toEqual([{ text: 'Your table is #2 in trivia' }])
    expect(triviaSection(guest, 'live', { ...data, running: false })).toEqual([])
    expect(triviaSection(guest, 'ended', { ...data, running: false })).toEqual([
      { text: 'Your table finished #2 in trivia' },
    ])
  })

  it('has no line without a table or standings', () => {
    expect(triviaSection(anonymous, 'live', data)).toEqual([])
    expect(triviaSection(guest, 'ended', { running: false, standings: [] })).toEqual([])
  })
})

describe('requestsSection', () => {
  it('shows the best ranked pending request and counts the rest', () => {
    const requests = [
      request('1', { voterIds: ['a', 'b'] }),
      request('2', mine),
      request('3', { ...mine, voterIds: ['a'] }),
    ]
    expect(requestsSection(guest, 'live', requests)).toEqual([{ text: 'Your request is #2 and 1 more' }])
  })

  it('counts a request by device or by guest record, not by upvote', () => {
    expect(requestsSection(anonymous, 'live', [request('1', mine)])).toHaveLength(1)
    expect(requestsSection(guest, 'live', [request('1', { requesterGuestId: 'g1' })])).toHaveLength(1)
    expect(requestsSection(guest, 'live', [request('1', { voterIds: ['v1'] })])).toEqual([])
    // Two unknowns are not a match.
    expect(requestsSection({ guestId: null, voterId: null, table: null }, 'live', [request('1')])).toEqual([])
  })

  it('shows only played songs after the event', () => {
    const waiting = request('1', mine)
    const played = (id: string) => request(id, { ...mine, status: 'played' })
    expect(requestsSection(guest, 'ended', [waiting])).toEqual([])
    expect(requestsSection(guest, 'ended', [waiting, played('2')])).toEqual([{ text: 'Your song was played' }])
    expect(requestsSection(guest, 'ended', [played('2'), played('3')])).toEqual([
      { text: 'Your song was played and 1 more' },
    ])
  })

  it('has no live line once nothing of yours is waiting', () => {
    expect(requestsSection(guest, 'live', [request('1', { ...mine, status: 'accepted' })])).toEqual([])
  })
})

describe('buildYourNight', () => {
  const data = {
    seating: { findHref },
    trivia: { running: true, standings: [{ tableId: 't7', rank: 1 }] },
    requests: [request('1', mine)],
  }

  it('joins the sections in order', () => {
    expect(buildYourNight(guest, 'live', data).map((line) => line.text)).toEqual([
      'Table 7',
      'Your table is #1 in trivia',
      'Your request is #1',
    ])
  })

  it('skips disabled apps and can be empty', () => {
    expect(buildYourNight(anonymous, 'live', { ...data, trivia: null, requests: null })).toEqual([])
  })
})
