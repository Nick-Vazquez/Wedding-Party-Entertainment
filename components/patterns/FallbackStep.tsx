'use client'

import { useCallback, useLayoutEffect, useReducer, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  canCommit as canCommitState,
  fallbackStepReducer,
  initialFallbackState,
  missingFields,
  toggleVisible,
  type FallbackFields,
  type FallbackMode,
} from './fallbackStepReducer'

type Focusable = { focus: () => void } | null
type FocusTarget = 'primary' | 'fallback' | null

export type UseFallbackStepOptions<F extends FallbackFields> = {
  /** Fallback field names in focus order, each mapped to ''. */
  emptyFallback: F
  /** Fallback fields that must be filled before commit. Defaults to all of them. */
  required?: readonly (keyof F & string)[]
  onCommit: (primary: string, fallback: F) => void
}

// Keeps the keyboard open on touch: a tap would otherwise blur the focused field first.
const keepFocus = (e: PointerEvent) => e.preventDefault()

/**
 * S2: a primary input with fallback fields behind a reversible step.
 * Owns the state and the keyboard and focus rules; the caller renders the inputs
 * and spreads the returned props onto them.
 */
export function useFallbackStep<F extends FallbackFields>({ emptyFallback, required, onCommit }: UseFallbackStepOptions<F>) {
  const [state, dispatch] = useReducer(fallbackStepReducer<F>, emptyFallback, initialFallbackState<F>)
  const keys = Object.keys(state.fallback) as (keyof F & string)[]

  const primaryRef = useRef<HTMLInputElement | null>(null)
  const fieldRefs = useRef(new Map<string, HTMLInputElement>())
  const pendingFocus = useRef<FocusTarget>(null)

  // Focus moves wait for the render that mounts (or keeps) their target.
  useLayoutEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    pendingFocus.current = null
    const el: Focusable = target === 'primary' ? primaryRef.current : (fieldRefs.current.get(keys[0]) ?? null)
    el?.focus()
  })

  const focusInside = () => {
    const active = typeof document === 'undefined' ? null : document.activeElement
    return active !== null && (active === primaryRef.current || [...fieldRefs.current.values()].includes(active as HTMLInputElement))
  }

  const open = () => {
    if (state.mode !== 'search' || state.primary.trim() === '') return
    pendingFocus.current = 'fallback'
    dispatch({ type: 'open' })
  }

  const back = () => {
    pendingFocus.current = 'primary'
    dispatch({ type: 'back' })
  }

  /** Resets after a commit. Focus returns to the primary only if it was already in the step. */
  const reset = () => {
    if (focusInside()) pendingFocus.current = 'primary'
    dispatch({ type: 'reset' })
  }

  const canCommit = canCommitState(state, required)

  const commit = () => {
    if (!canCommit) return
    onCommit(state.primary, state.fallback)
    reset()
  }

  const isEnter = (e: KeyboardEvent) => e.key === 'Enter' && !e.nativeEvent.isComposing

  const goBackOnEscape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || state.mode !== 'manual') return false
    // D-8: a CloseWatcher (RowEditor, drawers) treats an unhandled Escape as a close request.
    e.preventDefault()
    e.stopPropagation()
    back()
    return true
  }

  const onPrimaryKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (goBackOnEscape(e) || !isEnter(e)) return
    if (state.mode === 'manual') {
      e.preventDefault()
      fieldRefs.current.get(keys[0])?.focus()
    } else if (state.primary.trim() !== '') {
      e.preventDefault()
      open()
    }
  }

  const fieldKeyDown = (key: keyof F & string) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (goBackOnEscape(e) || !isEnter(e)) return
    // Never let Enter submit an enclosing form from here.
    e.preventDefault()
    const next = keys[keys.indexOf(key) + 1]
    if (next) fieldRefs.current.get(next)?.focus()
    else commit()
  }

  const setFieldRef = useCallback(
    (key: string) => (el: HTMLInputElement | null) => {
      if (el) fieldRefs.current.set(key, el)
      else fieldRefs.current.delete(key)
    },
    []
  )

  return {
    mode: state.mode,
    primary: state.primary,
    fallback: state.fallback,
    canCommit,
    /** Required fallback fields still blank, for the visible reason a disabled commit needs. */
    missing: missingFields(state, required),
    setPrimary: (value: string) => dispatch({ type: 'primary', value }),
    setFallback: (patch: Partial<F>) => dispatch({ type: 'fallback', patch }),
    open,
    back,
    reset,
    commit,
    primaryProps: {
      ref: primaryRef,
      enterKeyHint: 'next' as const,
      onKeyDown: onPrimaryKeyDown,
    },
    fallbackFieldProps: (key: keyof F & string) => ({
      ref: setFieldRef(key),
      enterKeyHint: (key === keys[keys.length - 1] ? 'done' : 'next') as 'done' | 'next',
      onKeyDown: fieldKeyDown(key),
    }),
    toggleProps: {
      mode: state.mode,
      visible: toggleVisible(state),
      onToggle: () => (state.mode === 'manual' ? back() : open()),
    },
    commitProps: {
      type: 'button' as const,
      disabled: !canCommit,
      onClick: commit,
      onPointerDown: keepFocus,
    },
  }
}

type FallbackStepToggleProps = {
  mode: FallbackMode
  visible: boolean
  onToggle: () => void
  /** Forward label, shown with a trailing →. */
  openLabel?: string
  /** Back label, shown with a leading ←. */
  backLabel?: string
  className?: string
}

/** S2: the one slot that flips between `Manual →` and `← Search`. Navigates only; never commits. */
export function FallbackStepToggle({
  mode,
  visible,
  onToggle,
  openLabel = 'Manual',
  backLabel = 'Search',
  className,
}: FallbackStepToggleProps) {
  if (!visible) return null
  return (
    <Button
      type="button"
      variant="outline"
      onPointerDown={keepFocus}
      onClick={onToggle}
      className={cn('h-11 shrink-0 lg:h-8', className)}
    >
      {mode === 'manual' ? (
        <>
          <ArrowLeft aria-hidden data-icon="inline-start" />
          {backLabel}
        </>
      ) : (
        <>
          {openLabel}
          <ArrowRight aria-hidden data-icon="inline-end" />
        </>
      )}
    </Button>
  )
}
