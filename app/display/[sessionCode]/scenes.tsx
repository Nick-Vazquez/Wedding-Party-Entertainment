/* eslint-disable @next/next/no-img-element */
'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { AnswerTally } from '@/components/AnswerTally'
import { Leaderboard } from '@/components/Leaderboard'
import type { DisplaySnapshot } from '@/lib/db/displaySnapshot'
import type { PlayingTrack } from '@/lib/domain/nowPlaying'

// Built in the browser so it points at the address this screen was opened on.
function useJoinQr(joinCode: string) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    QRCode.toString(`${window.location.origin}/event/${joinCode}`, { type: 'svg' }).then((svg) =>
      setSrc(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`)
    )
  }, [joinCode])
  return src
}

export function WelcomeScene({ event }: { event: DisplaySnapshot['event'] }) {
  const qr = useJoinQr(event.joinCode)
  return (
    <div className="flex h-full items-center justify-center gap-16">
      <div className="flex min-w-0 flex-col gap-6">
        {event.logoUrl && <img src={event.logoUrl} alt="" className="max-h-48 max-w-sm self-start object-contain" />}
        <h1 className="text-6xl font-bold tracking-tight">{event.name}</h1>
        {event.subtitle && <p className="text-3xl text-muted-foreground">{event.subtitle}</p>}
        {!event.ended && (
          <>
            <p className="text-4xl font-semibold">Scan to find your table</p>
            <p className="text-3xl">
              Join code <span className="font-bold tracking-widest">{event.joinCode}</span>
            </p>
          </>
        )}
      </div>
      {!event.ended && qr && <img src={qr} alt="QR code to join" className="size-[55vmin] shrink-0" />}
    </div>
  )
}

const requestedBy = (track: PlayingTrack) =>
  track.requesterName ? ` · requested by ${track.requesterName}` : ''

export function NowPlayingScene({ current, upcoming }: DisplaySnapshot['nowPlaying']) {
  if (!current) return null
  return (
    <div className="flex h-full flex-col justify-center gap-10">
      <div className="flex items-center gap-12">
        {current.albumArtUrl && (
          <img src={current.albumArtUrl} alt="" className="size-[40vmin] shrink-0 rounded-xl object-cover" />
        )}
        <div className="min-w-0">
          <p className="text-3xl text-muted-foreground">Now playing</p>
          <h1 className="mt-3 line-clamp-2 text-6xl leading-tight font-bold tracking-tight">{current.title}</h1>
          <p className="mt-3 truncate text-4xl">{current.artist}</p>
          {current.requesterName && (
            <p className="mt-3 truncate text-3xl text-muted-foreground">requested by {current.requesterName}</p>
          )}
        </div>
      </div>
      {upcoming.length > 0 && (
        <div>
          <h2 className="text-3xl font-semibold">Up next</h2>
          <ol className="mt-3 space-y-2 text-2xl">
            {upcoming.map((track, index) => (
              <li key={index} className="truncate">
                {track.title} — {track.artist}
                <span className="text-muted-foreground">{requestedBy(track)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

export function AnnouncementScene({ text }: { text: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <h1 className="text-center text-7xl font-bold tracking-tight break-words">{text}</h1>
    </div>
  )
}

export function TriviaScene({ question, tally }: Pick<DisplaySnapshot, 'question' | 'tally'>) {
  if (!question) return null
  return (
    <>
      <h1 className="text-5xl font-bold tracking-tight">{question.text}</h1>
      <div className="mt-8">
        <AnswerTally tally={tally} size="display" />
      </div>
      {question.correctChoiceIndex !== null && (
        <p className="mt-6 text-4xl font-bold text-primary">Correct answer: option {question.correctChoiceIndex + 1}</p>
      )}
    </>
  )
}

export function StandingsScene({ rows }: { rows: DisplaySnapshot['leaderboard'] }) {
  return (
    <>
      <h1 className="text-5xl font-bold tracking-tight">Leaderboard</h1>
      {/* Nobody scrolls the big screen, so a long list goes into two columns. */}
      <div className={`mt-6 grid items-start gap-x-12 ${rows.length > 10 ? 'grid-cols-2' : ''}`}>
        {(rows.length > 10 ? [rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))] : [rows]).map(
          (column, index) => (
            <Leaderboard key={index} rows={column} size="display" />
          )
        )}
      </div>
    </>
  )
}
