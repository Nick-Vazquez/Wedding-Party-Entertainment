import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getSiteContent, siteSlugs } from '@/lib/site/demoSite'
import { SiteHeader } from '@/components/site/SiteHeader'
import { Hero } from '@/components/site/Hero'
import { GuestNight } from '@/components/site/GuestNight'
import { NoAppStrip } from '@/components/site/NoAppStrip'
import { BeforeTheDay } from '@/components/site/BeforeTheDay'
import { AfterRecap } from '@/components/site/AfterRecap'
import { Testimonials } from '@/components/site/Testimonials'
import { Faq } from '@/components/site/Faq'
import { ClosingCta } from '@/components/site/ClosingCta'
import { SiteFooter } from '@/components/site/SiteFooter'

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return siteSlugs.map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = getSiteContent((await params).slug)
  if (!site) return {}
  return { title: `${site.business.name} · ${site.business.tagline}`, description: site.hero.sub }
}

export default async function SitePage({ params }: Props) {
  const site = getSiteContent((await params).slug)
  if (!site) notFound()
  const { business } = site

  return (
    <>
      <SiteHeader business={business} />
      <main>
        <Hero hero={site.hero} business={business} />
        <GuestNight content={site.guestNight} />
        <NoAppStrip content={site.noApp} />
        <BeforeTheDay content={site.beforeTheDay} />
        <AfterRecap content={site.afterRecap} businessName={business.name} />
        <Testimonials items={site.testimonials} />
        <Faq items={site.faq} />
        <ClosingCta content={site.closingCta} business={business} />
      </main>
      <SiteFooter business={business} />
    </>
  )
}
