import Link from 'next/link'
import { GuestScreen, PhoneFrame } from '@/components/site/GuestScreens'
import { sitePreview } from '@/lib/home/content'
import { SectionHeading } from './SectionHeading'

// Static browser-window mock. The inner `site-theme` scope shows the warm client-site
// palette next to the cool product page so the contrast reads as "their site, our product".
export function SitePreview() {
  return (
    <section className="border-t border-border py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading eyebrow={sitePreview.eyebrow} heading={sitePreview.heading} sub={sitePreview.sub} />
        <div className="relative mx-auto mt-16 max-w-4xl">
          <div aria-hidden className="absolute inset-x-10 -inset-y-6 rounded-full bg-primary/10 blur-3xl" />
          <div aria-hidden className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-[0_40px_100px_-30px_rgba(0,0,0,0.9)]">
            <div className="flex items-center gap-2 border-b border-border px-5 py-3">
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="ml-3 flex-1 rounded-full bg-background/60 px-4 py-1 text-xs text-muted-foreground">
                your-name.com
              </span>
            </div>
            <div className="site-theme relative grid items-center gap-8 px-6 py-10 sm:px-12 sm:py-14 md:grid-cols-[1.2fr_1fr]">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-widest text-primary">Wedding DJ</p>
                <p className="mt-3 font-display text-3xl leading-[1.05] tracking-tight sm:text-4xl">
                  Your dance floor, <em className="text-primary">full by nine.</em>
                </p>
                <p className="mt-4 max-w-sm text-sm text-muted-foreground">
                  Trivia at dinner, requests all night, a recap the next morning.
                </p>
                <span className="mt-6 inline-block rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground">
                  Check your date
                </span>
              </div>
              <div className="hidden justify-center md:flex">
                <div className="origin-top scale-75 -mb-24">
                  <PhoneFrame>
                    <GuestScreen kind="trivia" />
                  </PhoneFrame>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-10 text-center">
          <Link
            href={sitePreview.href}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-6 py-3 text-sm font-medium transition hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {sitePreview.ctaLabel} <span aria-hidden>&rarr;</span>
          </Link>
        </div>
      </div>
    </section>
  )
}
