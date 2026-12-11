import { earlyAccess } from '@/lib/home/content'

export function EarlyAccess() {
  return (
    <section className="border-t border-border py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/10 via-card to-card p-8 sm:p-14">
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-primary/15 blur-3xl" />
          <div className="relative grid gap-12 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="mb-4 text-xs font-medium uppercase tracking-widest text-primary">{earlyAccess.eyebrow}</p>
              <h2 className="font-display text-3xl leading-[1.1] tracking-tight sm:text-5xl">{earlyAccess.heading}</h2>
              <p className="mt-5 max-w-lg text-lg text-muted-foreground">{earlyAccess.body}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{earlyAccess.nextHeading}</p>
              <ul className="mt-5 space-y-4">
                {earlyAccess.next.map((n) => (
                  <li key={n.title} className="rounded-2xl border border-border bg-background/50 p-5">
                    <p className="font-display text-base tracking-tight">{n.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
