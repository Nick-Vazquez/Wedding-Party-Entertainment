import type { SiteContent } from '@/lib/site/siteContent'

export function BeforeTheDay({ content }: { content: SiteContent['beforeTheDay'] }) {
  return (
    <section id="how-it-works" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-widest text-primary">Before the day</p>
          <h2 className="mt-4 font-display text-4xl tracking-tight md:text-6xl">{content.heading}</h2>
          <p className="mt-5 text-lg text-muted-foreground">{content.sub}</p>
        </div>
        <ol className="relative mt-16 grid gap-12 md:grid-cols-3 md:gap-10">
          <div
            aria-hidden
            className="absolute left-0 right-0 top-8 hidden h-px bg-gradient-to-r from-transparent via-border to-transparent md:block"
          />
          {content.steps.map((step, i) => (
            <li key={step.title} className="relative">
              <span className="relative inline-block bg-background pr-5 font-display text-6xl leading-none tracking-tight text-primary md:text-7xl">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-6 text-xl font-medium">{step.title}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
