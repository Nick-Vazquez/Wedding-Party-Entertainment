import type { SiteContent } from '@/lib/site/siteContent'

// Deterministic fake QR: three finder squares plus pseudo-random modules.
const N = 11
const finder = (r: number, c: number) => (r < 3 && c < 3) || (r < 3 && c > N - 4) || (r > N - 4 && c < 3)
const cells = Array.from({ length: N * N }, (_, i) => {
  const r = Math.floor(i / N)
  const c = i % N
  return finder(r, c) || (r * 7 + c * 13 + r * c) % 3 === 0
})

export function NoAppStrip({ content }: { content: SiteContent['noApp'] }) {
  return (
    <section className="bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-5 py-14 sm:px-8 md:flex-row md:gap-14 md:py-16">
        <div aria-hidden className="shrink-0 rounded-2xl bg-primary-foreground p-3 shadow-xl">
          <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${N}, 1fr)` }}>
            {cells.map((on, i) => (
              <span key={i} className={`size-3 rounded-[2px] ${on ? 'bg-primary' : 'bg-transparent'}`} />
            ))}
          </div>
        </div>
        <div className="text-center md:text-left">
          <h2 className="font-display text-5xl leading-none tracking-tight sm:text-6xl">{content.heading}</h2>
          <p className="mt-3 max-w-xl text-lg opacity-85">{content.body}</p>
        </div>
      </div>
    </section>
  )
}
