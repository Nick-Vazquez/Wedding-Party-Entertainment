import { Check, Music2, Trophy, Users } from 'lucide-react'
import type { SiteContent } from '@/lib/site/siteContent'

export function AfterRecap({
  content,
  businessName,
}: {
  content: SiteContent['afterRecap']
  businessName: string
}) {
  return (
    <section className="py-24 md:py-32">
      <div className="mx-auto grid max-w-6xl items-center gap-16 px-6 lg:grid-cols-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-primary">After the party</p>
          <h2 className="mt-4 font-display text-4xl tracking-tight md:text-6xl">{content.heading}</h2>
          <p className="mt-5 text-lg text-muted-foreground">{content.body}</p>
          <ul className="mt-8 space-y-4">
            {content.bullets.map((b) => (
              <li key={b} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Check className="size-3.5" />
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        <div aria-hidden className="relative">
          <div className="absolute -inset-6 rounded-[2.5rem] bg-[radial-gradient(ellipse_at_center,oklch(0.83_0.13_78/0.18),transparent_70%)]" />
          <div className="relative rounded-3xl border border-border bg-gradient-to-b from-card to-background p-7 shadow-2xl md:p-9">
            <p className="text-xs font-medium uppercase tracking-widest text-primary">Your night, recapped</p>
            <p className="mt-3 font-display text-4xl tracking-tight md:text-5xl">Maya &amp; Daniel</p>
            <p className="text-sm text-muted-foreground">Oct 12</p>

            <div className="mt-7 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-border bg-background/40 p-4">
                <Users className="size-4 text-primary" />
                <p className="mt-3 font-display text-4xl leading-none">142</p>
                <p className="mt-1 text-sm text-muted-foreground">guests joined</p>
              </div>
              <div className="rounded-2xl border border-border bg-background/40 p-4">
                <Music2 className="size-4 text-primary" />
                <p className="mt-3 font-display text-4xl leading-none">318</p>
                <p className="mt-1 text-sm text-muted-foreground">songs requested</p>
              </div>
              <div className="col-span-2 flex items-center gap-4 rounded-2xl border border-primary/30 bg-primary/10 p-4">
                <Trophy className="size-6 shrink-0 text-primary" />
                <div>
                  <p className="font-display text-2xl leading-tight">Table 7</p>
                  <p className="text-sm text-muted-foreground">trivia champions</p>
                </div>
              </div>
            </div>

            <div className="mt-3 rounded-2xl border border-border bg-background/40 p-4">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Top request</p>
              <p className="mt-1 font-medium">September – Earth, Wind &amp; Fire</p>
            </div>

            <p className="mt-6 text-xs text-muted-foreground">Music by {businessName}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
