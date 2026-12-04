// A8: the "Your night" card. To add an app: write its section here, add its data
// to NightData and the list below, and load it in lib/db/yourNight.ts.
import { rankRequests } from './requestRanking'

export type NightIdentity = {
  guestId: string | null
  voterId: string | null
  table: { id: string; label: string } | null // the effective table
}
export type NightPhase = 'live' | 'ended'
export type NightLine = { text: string; link?: { href: string; label: string } }
export type NightSection<Data> = (identity: NightIdentity, phase: NightPhase, data: Data) => NightLine[]

export const seatingSection: NightSection<{ findHref: string }> = ({ table }, phase, { findHref }) => {
  if (!table) return []
  return [phase === 'live' ? { text: table.label, link: { href: findHref, label: 'Find it' } } : { text: table.label }]
}

export type NightTrivia = {
  running: boolean // a session is in progress
  standings: { tableId: string; rank: number }[] // empty until a revealed question was answered
}

export const triviaSection: NightSection<NightTrivia> = ({ table }, phase, { running, standings }) => {
  const rank = standings.find((s) => s.tableId === table?.id)?.rank
  if (rank === undefined || (phase === 'live' && !running)) return []
  return [{ text: `Your table ${phase === 'live' ? 'is' : 'finished'} #${rank} in trivia` }]
}

export type NightRequest = {
  id: string
  status: 'pending' | 'accepted' | 'played' // rejected ones excluded
  requestedAt: string
  requesterGuestId: string | null
  requesterVoterId: string | null
  voterIds: string[]
}

export const requestsSection: NightSection<NightRequest[]> = ({ guestId, voterId }, phase, requests) => {
  const mine = new Set(
    requests
      .filter(
        (r) =>
          (voterId !== null && r.requesterVoterId === voterId) || (guestId !== null && r.requesterGuestId === guestId)
      )
      .map((r) => r.id)
  )
  const more = (count: number) => (count > 1 ? ` and ${count - 1} more` : '')

  if (phase === 'ended') {
    const played = requests.filter((r) => r.status === 'played' && mine.has(r.id)).length
    return played ? [{ text: `Your song was played${more(played)}` }] : []
  }

  // Ranked as on the requests page: among everything still pending.
  const pending = requests.filter((r) => r.status === 'pending')
  const votes = pending.flatMap((r) => r.voterIds.map((id) => ({ requestId: r.id, voterId: id })))
  const ranked = rankRequests(pending, votes).filter((r) => mine.has(r.requestId))
  return ranked.length ? [{ text: `Your request is #${ranked[0].rank}${more(ranked.length)}` }] : []
}

// null means the event doesn't run that app.
export type NightData = {
  seating: { findHref: string }
  trivia: NightTrivia | null
  requests: NightRequest[] | null
}

// Card order.
const SECTIONS: NightSection<NightData>[] = [
  (identity, phase, data) => seatingSection(identity, phase, data.seating),
  (identity, phase, data) => (data.trivia ? triviaSection(identity, phase, data.trivia) : []),
  (identity, phase, data) => (data.requests ? requestsSection(identity, phase, data.requests) : []),
]

export function buildYourNight(identity: NightIdentity, phase: NightPhase, data: NightData): NightLine[] {
  return SECTIONS.flatMap((section) => section(identity, phase, data))
}
