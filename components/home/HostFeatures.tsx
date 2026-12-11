import { hostFeatures } from '@/lib/home/content'
import { SectionHeading } from './SectionHeading'

export function HostFeatures() {
  const [lead, ...rest] = hostFeatures.items
  return (
    <section className="border-t border-border py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading eyebrow={hostFeatures.eyebrow} heading={hostFeatures.heading} sub={hostFeatures.sub} />
        <div className="mt-16 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <article className="rounded-3xl border border-border bg-gradient-to-br from-primary/15 via-card to-card p-8 md:col-span-2">
            <p className="font-display text-xs uppercase tracking-widest text-primary">{lead.tag}</p>
            <h3 className="mt-6 font-display text-2xl tracking-tight sm:text-3xl">{lead.title}</h3>
            <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">{lead.body}</p>
          </article>
          {rest.map((f) => (
            <article key={f.title} className="rounded-3xl border border-border bg-card/60 p-8">
              <p className="font-display text-xs uppercase tracking-widest text-primary">{f.tag}</p>
              <h3 className="mt-6 font-display text-xl tracking-tight">{f.title}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">{f.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
