import { problem } from '@/lib/home/content'
import { SectionHeading } from './SectionHeading'

export function Problem() {
  return (
    <section className="border-t border-border py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading eyebrow={problem.eyebrow} heading={problem.heading} />
        <ul className="mt-16 grid gap-5 md:grid-cols-3">
          {problem.items.map((item, i) => (
            <li key={item.title} className="rounded-3xl border border-border bg-card/60 p-8">
              <p className="font-display text-sm text-primary">{String(i + 1).padStart(2, '0')}</p>
              <h3 className="mt-6 font-display text-xl tracking-tight">{item.title}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">{item.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
