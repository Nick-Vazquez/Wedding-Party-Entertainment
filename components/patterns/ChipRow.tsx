'use client'

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { revealDelta } from './overflowCues'
import { ScrollStrip } from './ScrollStrip'

export type Chip = {
  value: string
  label: string
  count?: number
  /** Accessible name when the visible label and count alone are ambiguous ("4, 8 guests"). */
  ariaLabel?: string
}

// Room left beside a revealed chip so it clears the strip's 1.5rem edge fade.
const REVEAL_PAD = 28

// Doc 05: a single-select filter as a sideways-scrolling row of toggle chips. The
// selected chip is filled, has aria-pressed, and is scrolled into view (S13 strip).
// 44px targets: the row is a Phone-tier control.
export function ChipRow({
  chips,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  className,
}: {
  chips: Chip[]
  value: string
  onValueChange: (value: string) => void
  'aria-label': string
  className?: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const firstReveal = useRef(true)

  useEffect(() => {
    const strip = scrollRef.current
    const chip = strip?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!strip || !chip) return
    // Measured against the strip, not scrollIntoView, so the page never scrolls vertically.
    const view = strip.getBoundingClientRect()
    const rect = chip.getBoundingClientRect()
    const delta = revealDelta(rect.left - view.left, rect.right - view.left, view.width, REVEAL_PAD)
    const instant = firstReveal.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    firstReveal.current = false
    if (delta !== 0) strip.scrollBy({ left: delta, behavior: instant ? 'instant' : 'smooth' })
  }, [value])

  return (
    <ScrollStrip scrollRef={scrollRef} className={cn('-mx-1 py-1', className)}>
      <div role="group" aria-label={ariaLabel} className="flex w-max gap-2 px-1">
        {chips.map((chip) => {
          const selected = chip.value === value
          return (
            <button
              key={chip.value}
              type="button"
              aria-pressed={selected}
              aria-label={chip.ariaLabel}
              onClick={() => onValueChange(chip.value)}
              className={cn(
                'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                selected
                  ? 'border-primary bg-primary font-medium text-primary-foreground'
                  : 'border-input bg-transparent hover:bg-muted'
              )}
            >
              {chip.label}
              {chip.count !== undefined && (
                <span className={cn('tabular-nums', selected ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                  {chip.count}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </ScrollStrip>
  )
}
