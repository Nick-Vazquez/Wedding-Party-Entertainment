import type { SiteContent } from '@/lib/site/siteContent'
import { GuestScreen, PhoneFrame, ScreenFrame } from './GuestScreens'

export function GuestNight({ content }: { content: SiteContent['guestNight'] }) {
  return (
    <section id="the-night" className="scroll-mt-16 border-t border-border py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-4xl leading-[1.05] tracking-tight sm:text-6xl">{content.heading}</h2>
          <p className="mt-5 text-lg text-muted-foreground">{content.sub}</p>
        </div>

        <ol className="relative mt-20 space-y-24 md:mt-28 md:space-y-32">
          <div
            aria-hidden
            className="absolute bottom-0 left-1/2 top-0 hidden w-px bg-gradient-to-b from-transparent via-border to-transparent md:block"
          />
          {content.features.map((f, i) => {
            const flip = i % 2 === 1
            const wide = f.key === 'bigScreen'
            return (
              <li key={f.key} className="relative grid items-center gap-10 md:grid-cols-2 md:gap-24">
                <div className={flip ? 'md:order-2' : ''}>
                  <p className="mb-4 inline-flex items-center gap-3 text-xs font-medium uppercase tracking-[0.22em] text-primary">
                    <span className="font-display text-base normal-case tracking-normal text-muted-foreground">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {f.moment}
                  </p>
                  <h3 className="font-display text-3xl leading-tight tracking-tight sm:text-5xl">{f.title}</h3>
                  <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground">{f.body}</p>
                </div>
                <div className={`relative flex justify-center ${flip ? 'md:order-1' : ''}`} aria-hidden>
                  <div className="absolute inset-0 m-auto size-72 rounded-full bg-primary/10 blur-3xl" />
                  <div className="relative flex w-full justify-center">
                    {wide ? (
                      <ScreenFrame>
                        <GuestScreen kind={f.key} />
                      </ScreenFrame>
                    ) : (
                      <PhoneFrame>
                        <GuestScreen kind={f.key} />
                      </PhoneFrame>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
