'use client'

import { useRef, type ReactNode, type RefObject } from 'react'
import { cn } from '@/lib/utils'
import { fadeMask } from './overflowCues'
import { useOverflowCues } from './useOverflowCues'

// S13: a horizontal strip that scrolls sideways when it overflows, with an edge fade on
// each side where content continues and no visible scrollbar. Pass `scrollRef` to
// reach the scroll container (e.g. to scroll an item into view).
export function ScrollStrip({
  children,
  className,
  scrollRef,
}: {
  children: ReactNode
  className?: string
  scrollRef?: RefObject<HTMLDivElement | null>
}) {
  const ownRef = useRef<HTMLDivElement>(null)
  const ref = scrollRef ?? ownRef
  const cues = useOverflowCues(ref, 'x')

  return (
    <div
      ref={ref}
      data-slot="scroll-strip"
      data-overflow-start={cues.start || undefined}
      data-overflow-end={cues.end || undefined}
      className={cn('overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className)}
      style={fadeMask('x', cues)}
    >
      {children}
    </div>
  )
}
