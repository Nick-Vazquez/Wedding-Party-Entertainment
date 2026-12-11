import { faq } from '@/lib/home/content'
import { SectionHeading } from './SectionHeading'

// Native <details>: accessible and works without client JS.
export function HomeFaq() {
  return (
    <section className="border-t border-border py-24 md:py-32">
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        <SectionHeading eyebrow={faq.eyebrow} heading={faq.heading} />
        <div className="mt-14 divide-y divide-border rounded-3xl border border-border bg-card/60">
          {faq.items.map((item) => (
            <details key={item.q} className="group px-6 py-5 sm:px-8">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-base tracking-tight marker:hidden [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden className="text-primary transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 leading-relaxed text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
