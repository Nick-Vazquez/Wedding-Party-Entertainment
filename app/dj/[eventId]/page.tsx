import { redirect } from 'next/navigation'

export const instant = false

export default async function EventIndexRedirect({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  redirect(`/dj/${eventId}/settings`)
}
