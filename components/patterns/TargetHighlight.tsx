'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

// Candidate standards "Pending-items inbox" and "Show the effect where it lands":
// an inbox item highlights the row it targets while hovered or focused, and the row
// flashes after the item is applied. Rows tag themselves with a string key; the inbox
// only knows keys, never the rows.

type State = {
  hovered: string | null
  flashed: ReadonlySet<string>
  // Bumped when a target should scroll itself into view.
  reveal: { key: string; seq: number } | null
}

type Controls = {
  /** Highlight while an inbox item is hovered or focused. `reveal` also scrolls it into view (keyboard focus). */
  hover: (key: string | null, reveal?: boolean) => void
  /** Highlight briefly and scroll the first target into view, e.g. after apply or "Go to". */
  flash: (keys: string[]) => void
}

const StateContext = createContext<State>({ hovered: null, flashed: new Set(), reveal: null })
const ControlsContext = createContext<Controls>({ hover: () => {}, flash: () => {} })

export function TargetHighlightProvider({ children, flashMs = 2500 }: { children: ReactNode; flashMs?: number }) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [flashed, setFlashed] = useState<ReadonlySet<string>>(new Set())
  const [reveal, setReveal] = useState<State['reveal']>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const hover = useCallback((key: string | null, doReveal = false) => {
    setHovered(key)
    if (!key) setReveal(null)
    else if (doReveal) setReveal((r) => ({ key, seq: (r?.seq ?? 0) + 1 }))
  }, [])

  const flash = useCallback(
    (keys: string[]) => {
      if (keys.length === 0) return
      clearTimeout(timer.current)
      setFlashed(new Set(keys))
      setReveal((r) => ({ key: keys[0], seq: (r?.seq ?? 0) + 1 }))
      // The reveal ends with the flash, so a later remount (router.refresh) doesn't scroll again.
      timer.current = setTimeout(() => {
        setFlashed(new Set())
        setReveal(null)
      }, flashMs)
    },
    [flashMs]
  )

  const state = useMemo(() => ({ hovered, flashed, reveal }), [hovered, flashed, reveal])
  const controls = useMemo(() => ({ hover, flash }), [hover, flash])

  return (
    <ControlsContext.Provider value={controls}>
      <StateContext.Provider value={state}>{children}</StateContext.Provider>
    </ControlsContext.Provider>
  )
}

export function useHighlightControls(): Controls {
  return useContext(ControlsContext)
}

/** Ring for a highlighted row; apply when `highlighted` is true. */
export const HIGHLIGHT_CLASS = 'ring-2 ring-primary bg-primary/5 transition-shadow'

// A row (or section) that an inbox item can target. Pass `attach` as (or call it from)
// the root's ref and spread `targetProps` on it. `attach` is a plain callback rather than
// a ref object, so it composes with other callback refs (dnd-kit's setNodeRef).
export function useTargetHighlight<T extends HTMLElement>(key: string | null) {
  const { hovered, flashed, reveal } = useContext(StateContext)
  const element = useRef<T | null>(null)
  const highlighted = key !== null && (hovered === key || flashed.has(key))
  const revealSeq = key !== null && reveal?.key === key ? reveal.seq : null
  const attach = useCallback((el: T | null) => {
    element.current = el
  }, [])

  // Also runs on mount, so a row rendered after a navigation ("Go to") still scrolls.
  useEffect(() => {
    if (revealSeq !== null) element.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [revealSeq])

  return {
    attach,
    highlighted,
    targetProps: { 'data-highlight-target': key ?? undefined, 'data-highlighted': highlighted || undefined },
  }
}
