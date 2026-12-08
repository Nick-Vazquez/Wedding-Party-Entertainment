import type { Metadata } from 'next'
import { requireDjOwnedEvent } from '@/lib/auth/requireDjOwnedEvent'
import { loadSongExportInput } from '@/lib/db/songExport'
import { buildSongExport, EXPORT_SECTIONS, type ExportRow } from '@/lib/domain/songExport'

export const instant = false

export const metadata: Metadata = { robots: { index: false, follow: false } }

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <main className="mx-auto w-full max-w-2xl p-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </main>
  )
}

export default async function SongListPrintPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  // Redirects (auth) must stay outside the try/catch below.
  const { supabase, event } = await requireDjOwnedEvent(eventId)

  let loaded: ExportRow[] | null = null
  try {
    loaded = buildSongExport(await loadSongExportInput(supabase, eventId))
  } catch (err) {
    console.error('song list print failed', err)
  }

  if (!loaded) {
    return <Notice title="Song list unavailable" body="Something went wrong loading the songs. Try again in a moment." />
  }
  const rows = loaded
  if (rows.length === 0) {
    return <Notice title="No songs yet" body="Add songs on the Planning tab, then print the list." />
  }

  return (
    <main className="mx-auto w-full max-w-4xl bg-background p-4 text-sm text-foreground print:max-w-none print:p-0 print:text-[11px]">
      <h1 className="mb-3 border-b pb-2 text-lg font-semibold print:text-base">
        {event.name} <span className="font-normal text-muted-foreground">Song list</span>
      </h1>
      {EXPORT_SECTIONS.map(({ key, label }) => {
        const section = rows.filter((r) => r.section === key)
        return (
          <section key={key} aria-labelledby={key} className="mb-4">
            <h2 id={key} className="font-semibold break-after-avoid">
              {label}
            </h2>
            {section.length === 0 ? (
              <p className="text-muted-foreground">None</p>
            ) : (
              <ul>
                {section.map((r) => (
                  <li key={r.order} className="border-b py-1.5 break-inside-avoid">
                    <label className="flex items-start gap-3">
                      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" />
                      <span className="min-w-0 break-words">
                        {r.moment && (
                          <span className="block text-muted-foreground">
                            {[r.plannedTime, r.moment].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        <span className="font-medium">{r.song.title}</span> — {r.song.artist}
                        {r.note && <span className="block whitespace-pre-line">{r.note}</span>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </main>
  )
}
