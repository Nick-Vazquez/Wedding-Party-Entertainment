import type { Metadata } from 'next'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { getDjProfile } from '@/lib/db/djProfiles'
import { getPlanning, getPlanningUpdatedAt, listRunOfShow } from '@/lib/db/runOfShow'
import { buildPrintSheet, type PrintSheet, type PrintView } from '@/lib/domain/runOfShowPrint'

export const instant = false

export const metadata: Metadata = { robots: { index: false, follow: false } }

type Loaded = { sheet: PrintSheet; date: string | null; updated: string | null; business: string | null }

// A bad timezone or instant only drops the formatted value (null); the sheet still renders.
function formatInstant(iso: string, timeZone: string, opts: Intl.DateTimeFormatOptions): string | null {
  try {
    return new Intl.DateTimeFormat('en-US', { ...opts, timeZone }).format(new Date(iso))
  } catch {
    return null
  }
}

const STAMP: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <main className="mx-auto w-full max-w-2xl p-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </main>
  )
}

export default async function RunOfShowPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>
  searchParams: Promise<{ view?: string | string[] }>
}) {
  const { eventId } = await params
  const { view: rawView } = await searchParams
  const view: PrintView = rawView === 'vendor' ? 'vendor' : 'dj'
  // Redirects (auth) must stay outside the try/catch below.
  const { supabase, event } = await requireDjOwnedEvent(eventId)

  let loaded: Loaded | null = null
  try {
    const [items, planning, planningUpdatedAt, profile] = await Promise.all([
      listRunOfShow(supabase, eventId),
      getPlanning(supabase, eventId),
      getPlanningUpdatedAt(supabase, eventId),
      getDjProfile(event.djUserId),
    ])
    const sheet = buildPrintSheet(items, planning, view, planningUpdatedAt)
    loaded = {
      sheet,
      date:
        event.startsAt && event.timezone
          ? formatInstant(event.startsAt, event.timezone, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
          : null,
      updated: sheet.lastUpdated
        ? (formatInstant(sheet.lastUpdated, event.timezone ?? 'UTC', STAMP) ?? formatInstant(sheet.lastUpdated, 'UTC', STAMP))
        : null,
      business: profile?.businessName ?? null,
    }
  } catch (err) {
    console.error('run of show print failed', err)
    loaded = null
  }

  if (!loaded) {
    return <Notice title="Run of show unavailable" body="Something went wrong loading this run of show. Try again in a moment." />
  }
  const { sheet, date, updated, business } = loaded
  if (sheet.rows.length === 0) {
    return <Notice title="No run of show yet" body="Build one on the Planning tab, then print it." />
  }

  return (
    <main className="mx-auto w-full max-w-4xl bg-background p-4 text-sm text-foreground print:max-w-none print:p-0 print:text-[11px]">
      <header className="mb-3 border-b pb-2">
        <h1 className="text-lg font-semibold print:text-base">
          {event.name} <span className="font-normal text-muted-foreground">{view === 'vendor' ? 'Vendor sheet' : 'DJ sheet'}</span>
        </h1>
        {date && <p>{date}</p>}
        {sheet.couple.length > 0 && <p>Couple: {sheet.couple.join(' & ')}</p>}
        {sheet.introduction && <p>Introduction: {sheet.introduction}</p>}
        {(sheet.venue.name || sheet.venue.address) && (
          <p>Venue: {[sheet.venue.name, sheet.venue.address].filter(Boolean).join(', ')}</p>
        )}
        {(sheet.contact.name || sheet.contact.phone) && (
          <p>Contact: {[sheet.contact.name, sheet.contact.phone].filter(Boolean).join(', ')}</p>
        )}
        {sheet.hardStop && <p>Hard stop: {sheet.hardStop}</p>}
        {sheet.notes && <p className="whitespace-pre-line">Notes: {sheet.notes}</p>}
        <p className="text-xs text-muted-foreground">
          {business && <>{business}. </>}
          {updated && <>Last updated {updated}</>}
        </p>
      </header>
      <ol className="flex flex-col" aria-label="Run of show">
        {sheet.rows.map((r) => (
          <li key={r.id} className="grid gap-x-3 border-b py-1.5 break-inside-avoid sm:grid-cols-[5.5rem_1fr]">
            <div className="font-medium tabular-nums">{r.time}</div>
            <div className="flex flex-col gap-0.5">
              <div>
                <span className="font-medium">{r.title}</span>
                {r.duration && <span className="text-muted-foreground"> ({r.duration})</span>}
                {r.vendors.length > 0 && <span className="text-muted-foreground"> [{r.vendors.join(', ')}]</span>}
              </div>
              {r.people.length > 0 && <div>{r.people.join('; ')}</div>}
              {r.cue && <div>Cue: {r.cue}</div>}
              {r.vendorNotes && <div className="whitespace-pre-line">Vendors: {r.vendorNotes}</div>}
              {r.song && (
                <div>
                  Song: {r.song}
                  {r.songNote && <> ({r.songNote})</>}
                </div>
              )}
              {r.script && <div className="whitespace-pre-line">Script: {r.script}</div>}
              {r.djNotes && <div className="whitespace-pre-line">DJ notes: {r.djNotes}</div>}
            </div>
          </li>
        ))}
      </ol>
    </main>
  )
}
