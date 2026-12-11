import type { Testimonial } from '@/lib/site/siteContent'

export function Testimonials({ items }: { items: Testimonial[] }) {
  return (
    <section className="py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <p className="text-xs font-medium uppercase tracking-widest text-primary">Kind words</p>
        <h2 className="mt-4 max-w-2xl font-display text-4xl tracking-tight md:text-6xl">
          Loved by couples, remembered by guests
        </h2>
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {items.map((t) => (
            <figure
              key={t.name}
              className="flex flex-col rounded-3xl border border-border bg-gradient-to-b from-card to-card/40 p-8"
            >
              <span aria-hidden className="font-display text-7xl leading-none text-primary">
                &ldquo;
              </span>
              <blockquote className="mt-2 flex-1 font-display text-2xl italic leading-snug">
                {t.quote}
              </blockquote>
              <figcaption className="mt-8 border-t border-border pt-5">
                <p className="font-medium">{t.name}</p>
                <p className="text-sm text-muted-foreground">{t.event}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
