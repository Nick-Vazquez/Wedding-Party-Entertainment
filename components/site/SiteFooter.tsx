import type { SiteBusiness } from '@/lib/site/siteContent'

// Static year: cacheComponents makes new Date() in a server component a prerender hazard.
const YEAR = 2026

export function SiteFooter({ business }: { business: SiteBusiness }) {
  return (
    <footer className="border-t border-border py-14">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 md:flex-row md:justify-between">
        <div>
          <p className="font-display text-3xl tracking-tight">{business.name}</p>
          <p className="mt-2 text-muted-foreground">{business.tagline}</p>
          <p className="mt-1 text-sm text-muted-foreground">{business.serviceArea}</p>
        </div>
        <nav className="flex flex-col gap-2 text-sm md:items-end">
          <a href={business.bookingUrl} className="text-foreground hover:text-primary">
            Book your date
          </a>
          {business.instagramHandle && (
            <a
              href={`https://instagram.com/${business.instagramHandle}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground hover:text-primary"
            >
              Instagram @{business.instagramHandle}
            </a>
          )}
        </nav>
      </div>
      <div className="mx-auto mt-10 flex max-w-6xl flex-col gap-1 px-6 text-xs text-muted-foreground md:flex-row md:justify-between">
        <p>
          &copy; {YEAR} {business.name}
        </p>
        <p>Guest experience powered by Jerome Connect</p>
      </div>
    </footer>
  )
}
