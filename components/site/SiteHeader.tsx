import type { SiteBusiness } from '@/lib/site/siteContent'

export function SiteHeader({ business }: { business: SiteBusiness }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
        <a href="#top" className="flex items-center gap-2.5">
          {business.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={business.logoUrl} alt="" className="size-7 rounded-full object-cover" />
          )}
          <span className="font-display text-2xl tracking-tight">{business.name}</span>
        </a>
        <a
          href={business.bookingUrl}
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Check your date
        </a>
      </div>
    </header>
  )
}
