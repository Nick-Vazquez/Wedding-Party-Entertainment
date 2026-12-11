import { Suspense } from 'react'
import { CodeBanner } from '@/components/home/CodeBanner'
import { EarlyAccess } from '@/components/home/EarlyAccess'
import { GuestFeatures } from '@/components/home/GuestFeatures'
import { Hero } from '@/components/home/Hero'
import { HeroEmailForm } from '@/components/home/HeroEmailForm'
import { HomeFaq } from '@/components/home/HomeFaq'
import { HomeFooter } from '@/components/home/HomeFooter'
import { HomeHeader } from '@/components/home/HomeHeader'
import { HostFeatures } from '@/components/home/HostFeatures'
import { Problem } from '@/components/home/Problem'
import { SectionHeading } from '@/components/home/SectionHeading'
import { SitePreview } from '@/components/home/SitePreview'
import { ThreeSteps } from '@/components/home/ThreeSteps'
import { WaitlistForm } from '@/components/home/WaitlistForm'
import { WaitlistProvider } from '@/components/home/WaitlistProvider'

export default function Home() {
  return (
    <div className="product-theme min-h-screen bg-background text-foreground">
      <HomeHeader />
      <main>
      <Suspense fallback={null}>
        <CodeBanner />
      </Suspense>
      <WaitlistProvider>
        <Hero emailSlot={<HeroEmailForm />} />
        <Problem />
        <GuestFeatures />
        <HostFeatures />
        <SitePreview />
        <ThreeSteps />
        <EarlyAccess />
        <HomeFaq />
        <section id="waitlist" className="scroll-mt-20 border-t border-border py-24 md:py-32">
          <div className="mx-auto max-w-2xl px-5 sm:px-8">
            <SectionHeading
              eyebrow="Join the waitlist"
              heading="Get early access."
              sub="Tell us a little about your nights and we will be in touch as spots open."
            />
            <div className="mt-12">
              <WaitlistForm />
            </div>
          </div>
        </section>
      </WaitlistProvider>
      </main>
      <HomeFooter />
    </div>
  )
}
