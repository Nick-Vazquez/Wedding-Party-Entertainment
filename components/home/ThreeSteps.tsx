import { steps } from '@/lib/home/content'
import { SectionHeading } from './SectionHeading'

export function ThreeSteps() {
  return (
    <section className="border-t border-border py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading eyebrow={steps.eyebrow} heading={steps.heading} />
        <ol className="relative mt-16 grid gap-5 md:grid-cols-3">
          {steps.items.map((s, i) => (
            <li key={s.title} className="rounded-3xl border border-border bg-card/60 p-8">
              <span className="grid size-10 place-items-center rounded-full border border-primary/40 bg-primary/10 font-display text-sm text-primary">
                {i + 1}
              </span>
              <h3 className="mt-8 font-display text-xl tracking-tight">{s.title}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
