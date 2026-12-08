'use client'

import { useRef, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { useOverflowCues } from './useOverflowCues'

const FADE = '1.5rem'

// A mask instead of a coloured overlay, so the fade works on any background.
function fadeMask(start: boolean, end: boolean): CSSProperties | undefined {
  if (!start && !end) return undefined
  const top = start ? `transparent, black ${FADE}` : 'black, black'
  const bottom = end ? `black calc(100% - ${FADE}), transparent` : 'black, black'
  const mask = `linear-gradient(to bottom, ${top}, ${bottom})`
  return { maskImage: mask, WebkitMaskImage: mask }
}

// S3 + S13: a height-capped list with its controls outside the scroll area and an
// edge fade on each side where more content continues.
export function BoundedList({
  controls,
  children,
  className,
  maxHeightClassName = 'max-h-[60dvh]',
  'aria-label': ariaLabel,
}: {
  controls?: ReactNode
  children: ReactNode
  className?: string
  maxHeightClassName?: string
  'aria-label'?: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const { start, end } = useOverflowCues(scrollRef, 'y')

  return (
    <div data-slot="bounded-list" className={cn('flex min-h-0 flex-col gap-3', className)}>
      {controls}
      {/* S3: keep default scroll chaining (no overscroll-behavior) so the page takes over at the end. */}
      <div
        ref={scrollRef}
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        data-overflow-start={start || undefined}
        data-overflow-end={end || undefined}
        className={cn(
          'overflow-y-auto rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
          maxHeightClassName
        )}
        style={fadeMask(start, end)}
      >
        {children}
      </div>
    </div>
  )
}
