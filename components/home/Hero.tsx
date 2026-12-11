import type { ReactNode } from 'react'
import { GuestScreen, PhoneFrame } from '@/components/site/GuestScreens'
import { hero } from '@/lib/home/content'

const queue = [
  ['September', 'Earth, Wind & Fire', 24],
  ['Mr. Brightside', 'The Killers', 15],
  ['Valerie', 'Amy Winehouse', 9],
] as const

// Static, CSS-only stand-in for the DJ's queue view.
function QueueCard() {
  return (
    <div className="w-60 rounded-2xl border border-border bg-card/90 p-4 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-medium uppercase tracking-widest text-primary">Request queue</p>
        <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span className="size-1.5 rounded-full bg-primary" /> Live
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {queue.map(([title, artist, votes], i) => (
          <li key={title} className="flex items-center gap-2 rounded-xl border border-border bg-background/60 px-2.5 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs">{title}</p>
              <p className="truncate text-[10px] text-muted-foreground">{artist}</p>
            </div>
            <span className="text-[10px] text-muted-foreground">{votes}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                i === 0 ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground'
              }`}
            >
              Accept
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Hero({ emailSlot }: { emailSlot: ReactNode }) {
  return (
    <section id="top" className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(60% 50% at 80% 15%, oklch(0.8 0.14 215 / 0.2), transparent 70%), radial-gradient(45% 45% at 5% 85%, oklch(0.55 0.18 265 / 0.22), transparent 70%), linear-gradient(oklch(1 0 0 / 0.05) 1px, transparent 1px), linear-gradient(90deg, oklch(1 0 0 / 0.05) 1px, transparent 1px)',
          backgroundSize: 'auto, auto, 40px 40px, 40px 40px',
          maskImage: 'linear-gradient(to bottom, black 60%, transparent)',
        }}
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-24 pt-16 sm:px-8 md:pb-32 md:pt-24 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="mb-6 text-xs font-medium uppercase tracking-widest text-primary">{hero.eyebrow}</p>
          <h1 className="font-display text-4xl leading-[1.05] tracking-tighter sm:text-5xl lg:text-6xl">
            {hero.headline}
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">{hero.sub}</p>
          <div className="mt-9 max-w-md">{emailSlot}</div>
          <p className="mt-4 text-xs text-muted-foreground">{hero.ctaNote}</p>
        </div>
        <div aria-hidden className="relative mx-auto h-[28rem] w-full max-w-sm sm:h-[31rem]">
          <div className="absolute right-0 top-0 rotate-3">
            <PhoneFrame>
              <GuestScreen kind="requests" />
            </PhoneFrame>
          </div>
          <div className="absolute -left-2 bottom-2 z-10 -rotate-3 sm:-left-8">
            <QueueCard />
          </div>
        </div>
      </div>
    </section>
  )
}
