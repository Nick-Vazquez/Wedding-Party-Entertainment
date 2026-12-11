import type { SiteBusiness, SiteContent } from '@/lib/site/siteContent'

export function ClosingCta({
  content,
  business,
}: {
  content: SiteContent['closingCta']
  business: SiteBusiness
}) {
  return (
    <section id="book" className="relative scroll-mt-20 overflow-hidden py-28 md:py-40">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[44rem] max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,oklch(0.83_0.13_78/0.22),transparent_65%)]"
      />
      <div className="relative mx-auto max-w-3xl px-6 text-center">
        <h2 className="font-display text-5xl tracking-tight md:text-7xl">{content.heading}</h2>
        <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">{content.sub}</p>
        <a
          href={business.bookingUrl}
          className="mt-10 inline-flex h-12 items-center justify-center rounded-full bg-primary px-8 text-base font-medium text-primary-foreground transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {content.ctaLabel}
        </a>
      </div>
    </section>
  )
}
