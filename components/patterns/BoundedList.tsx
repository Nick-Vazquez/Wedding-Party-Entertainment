'use client'

import { useRef, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { fadeMask } from './overflowCues'
import { useOverflowCues } from './useOverflowCues'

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
  const cues = useOverflowCues(scrollRef, 'y')

  return (
    <div data-slot="bounded-list" className={cn('flex min-h-0 flex-col gap-3', className)}>
      {controls}
      {/* S3: keep default scroll chaining (no overscroll-behavior) so the page takes over at the end. */}
      <div
        ref={scrollRef}
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        data-overflow-start={cues.start || undefined}
        data-overflow-end={cues.end || undefined}
        className={cn(
          'overflow-y-auto rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
          maxHeightClassName
        )}
        style={fadeMask('y', cues)}
      >
        {children}
      </div>
    </div>
  )
}
