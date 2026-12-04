import { connection } from 'next/server'
import { loadDisplaySnapshot } from '@/lib/db/displaySnapshot'
import { noindexMetadata } from '@/app/guestMetadata'
import DisplayClient from './DisplayClient'

export const instant = false
export const metadata = noindexMetadata

export default async function DisplayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  // Keeps the prerender pass out of the catch below.
  await connection()
  // A failed load is not an error screen: the client keeps retrying.
  const snapshot = await loadDisplaySnapshot(sessionCode).catch((err) => {
    console.error('Display load failed', err)
    return undefined
  })

  if (snapshot === null) {
    return <main><p>Session not found.</p></main>
  }

  return <DisplayClient code={sessionCode} initial={snapshot ?? null} />
}
