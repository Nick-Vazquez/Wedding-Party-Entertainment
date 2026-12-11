import { GuestScreen, PhoneFrame } from '@/components/site/GuestScreens'
import { guestFeatures } from '@/lib/home/content'
import { SectionHeading } from './SectionHeading'

// Phone frames are fixed-size; scale them down at xl so all five fit one row, and use a
// horizontal scroll-snap rail below that.
export function GuestFeatures() {
  return (
    <section className="relative overflow-hidden border-t border-border py-24 md:py-32">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/3 size-[40rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading eyebrow={guestFeatures.eyebrow} heading={guestFeatures.heading} sub={guestFeatures.sub} />
      </div>
      <ul className="relative mx-auto mt-16 flex max-w-[92rem] snap-x snap-mandatory gap-6 overflow-x-auto px-5 pb-6 sm:px-8 xl:justify-center xl:overflow-visible">
        {guestFeatures.items.map((f) => (
          <li key={f.key} className="flex w-60 shrink-0 snap-center flex-col items-center xl:w-52">
            <div aria-hidden className="origin-top xl:-mb-[5.5rem] xl:scale-[0.82]">
              <PhoneFrame>
                <GuestScreen kind={f.key} />
              </PhoneFrame>
            </div>
            <p className="mt-8 text-xs font-medium uppercase tracking-widest text-primary">{f.moment}</p>
            <h3 className="mt-2 text-center font-display text-lg tracking-tight">{f.title}</h3>
            <p className="mt-2 text-center text-sm leading-relaxed text-muted-foreground">{f.body}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
