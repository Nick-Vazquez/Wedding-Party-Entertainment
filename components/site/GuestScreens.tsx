import type { ReactNode } from 'react'
import type { GuestFeatureKey } from '@/lib/site/siteContent'

export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-[27rem] w-[13.5rem] shrink-0 rounded-[2.4rem] border border-white/15 bg-black p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] sm:h-[29rem] sm:w-[14.5rem]">
      <div className="absolute left-1/2 top-3.5 z-10 h-4 w-16 -translate-x-1/2 rounded-full bg-black" />
      <div className="h-full overflow-hidden rounded-[1.9rem] bg-gradient-to-b from-[oklch(0.24_0.04_290)] to-[oklch(0.17_0.025_285)] px-3.5 pb-4 pt-9 text-[11px] text-foreground">
        {children}
      </div>
    </div>
  )
}

export function ScreenFrame({ children }: { children: ReactNode }) {
  return (
    <div className="w-full max-w-md">
      <div className="rounded-2xl border border-white/15 bg-black p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">
        <div className="aspect-video overflow-hidden rounded-xl bg-gradient-to-br from-[oklch(0.26_0.06_300)] to-[oklch(0.17_0.025_285)] p-5 text-xs text-foreground">
          {children}
        </div>
      </div>
      <div className="mx-auto h-2 w-24 rounded-b-lg bg-white/10" />
    </div>
  )
}

const label = 'text-[9px] font-medium uppercase tracking-[0.18em] text-primary'

function TableFinder() {
  const tables = Array.from({ length: 12 }, (_, i) => i + 1)
  return (
    <div className="flex h-full flex-col gap-3">
      <p className={label}>Find your table</p>
      <div className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm">Aunt Rosa</div>
      <div className="rounded-xl bg-primary px-3 py-3 text-primary-foreground">
        <p className="text-[10px] opacity-75">Welcome, Rosa</p>
        <p className="font-display text-2xl leading-none">You&rsquo;re at Table 7</p>
      </div>
      <div className="grid flex-1 grid-cols-4 content-start gap-2 pt-1">
        {tables.map((t) => (
          <span
            key={t}
            className={`grid aspect-square place-items-center rounded-full text-[9px] ${
              t === 7 ? 'bg-primary text-primary-foreground ring-4 ring-primary/30' : 'border border-white/15 text-muted-foreground'
            }`}
          >
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}

function Trivia() {
  const opts = ['A coffee shop', 'College dorm', 'A friend’s party', 'On a plane']
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex justify-between">
        <p className={label}>Question 3</p>
        <p className="text-[9px] text-muted-foreground">0:18</p>
      </div>
      <p className="font-display text-xl leading-tight">Where did Maya &amp; Daniel first meet?</p>
      <div className="space-y-1.5">
        {opts.map((o, i) => (
          <div
            key={o}
            className={`rounded-xl border px-3 py-2 ${i === 2 ? 'border-primary bg-primary/15' : 'border-white/15 bg-white/5'}`}
          >
            <span className="mr-2 text-muted-foreground">{'ABCD'[i]}</span>
            {o}
          </div>
        ))}
      </div>
      <p className="mt-auto text-center text-[10px] text-muted-foreground">Table 7 · 5 of 8 voted</p>
    </div>
  )
}

function Requests() {
  const songs = [
    ['September', 'Earth, Wind & Fire', 24, true],
    ['Dancing Queen', 'ABBA', 18, false],
    ['Mr. Brightside', 'The Killers', 15, false],
    ['Valerie', 'Amy Winehouse', 9, false],
  ] as const
  return (
    <div className="flex h-full flex-col gap-3">
      <p className={label}>Request a song</p>
      <div className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-muted-foreground">Search songs…</div>
      <div className="space-y-1.5">
        {songs.map(([t, a, v, next]) => (
          <div key={t} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs">{t}</p>
              <p className="truncate text-[9px] text-muted-foreground">{a}</p>
              {next && (
                <span className="mt-0.5 inline-block rounded-full bg-primary px-1.5 text-[8px] font-medium text-primary-foreground">
                  Up next
                </span>
              )}
            </div>
            <div className="text-center leading-tight">
              <p className="text-primary">▲</p>
              <p className="text-[10px]">{v}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function BigScreen() {
  const rows = [
    ['Table 4', 12],
    ['Table 7', 11],
    ['Table 2', 9],
    ['Table 9', 7],
  ] as const
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-baseline justify-between">
        <p className="font-display text-xl">Leaderboard</p>
        <p className={label}>After question 5</p>
      </div>
      <div className="mt-3 space-y-2">
        {rows.map(([t, s], i) => (
          <div key={t} className="flex items-center gap-3">
            <span className="w-4 font-display text-lg text-muted-foreground">{i + 1}</span>
            <span className="w-14">{t}</span>
            <div className="h-2.5 flex-1 rounded-full bg-white/10">
              <div
                className={`h-full rounded-full ${i === 0 ? 'bg-primary' : 'bg-white/40'}`}
                style={{ width: `${(s / 12) * 100}%` }}
              />
            </div>
            <span className="w-5 text-right">{s}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Recap() {
  const stats = [
    ['3', 'songs requested'],
    ['2nd', 'trivia place'],
    ['Table 7', 'your crew'],
  ]
  return (
    <div className="flex h-full flex-col gap-3">
      <p className={label}>Maya &amp; Daniel · Oct 12</p>
      <p className="font-display text-3xl leading-none">Your night</p>
      <div className="space-y-2">
        {stats.map(([n, l]) => (
          <div key={l} className="flex items-baseline justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
            <span className="font-display text-2xl text-primary">{n}</span>
            <span className="text-muted-foreground">{l}</span>
          </div>
        ))}
      </div>
      <div className="mt-auto rounded-xl bg-primary px-3 py-2 text-center font-medium text-primary-foreground">
        Share my card
      </div>
    </div>
  )
}

export function GuestScreen({ kind }: { kind: GuestFeatureKey }) {
  switch (kind) {
    case 'tableFinder':
      return <TableFinder />
    case 'trivia':
      return <Trivia />
    case 'requests':
      return <Requests />
    case 'bigScreen':
      return <BigScreen />
    case 'recap':
      return <Recap />
  }
}
