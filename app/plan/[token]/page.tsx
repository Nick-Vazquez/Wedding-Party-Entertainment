import type { Metadata } from 'next'
import { loadPlanPage } from '@/lib/db/planPage'
import { InactiveLink, PlanForm } from './PlanForm'

export const instant = false

// The token is in the URL: never indexed, and never sent on as a Referer
// (the DJ's booking link, album art).
export const metadata: Metadata = {
  title: 'Plan your music',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function PlanPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const page = await loadPlanPage(token)
  if (!page) return <InactiveLink />
  return <PlanForm token={token} initial={page} />
}
