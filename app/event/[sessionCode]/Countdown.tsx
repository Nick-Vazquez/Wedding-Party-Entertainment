'use client'

import { useEffect, useState } from 'react'
import { formatCountdown } from '@/lib/domain/eventTime'

// Counts down from the server's reading of the time left, not the phone's clock.
export default function Countdown({ msLeft }: { msLeft: number }) {
  const [left, setLeft] = useState(msLeft)

  useEffect(() => {
    const mountedAt = Date.now()
    const tick = () => setLeft(msLeft - (Date.now() - mountedAt))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [msLeft])

  if (left <= 0) return null
  return (
    <p role="timer" className="text-2xl font-semibold tabular-nums">
      {formatCountdown(left)}
    </p>
  )
}
