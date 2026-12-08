// S2: the two-step state machine behind FallbackStep. Pure so it can be tested in node (D-3).

export type FallbackMode = 'search' | 'manual'

export type FallbackFields = Record<string, string>

export type FallbackState<F extends FallbackFields> = {
  mode: FallbackMode
  primary: string
  fallback: F
}

export type FallbackAction<F extends FallbackFields> =
  | { type: 'primary'; value: string }
  | { type: 'fallback'; patch: Partial<F> }
  /** Ignored while the primary input is blank: the forward control only exists once it has a value. */
  | { type: 'open' }
  /** Discards the fallback fields, never the primary input. */
  | { type: 'back' }
  /** After any commit (fallback or a picked result), from either mode. */
  | { type: 'reset' }

function blank<F extends FallbackFields>(fields: F): F {
  return Object.fromEntries(Object.keys(fields).map((k) => [k, ''])) as F
}

export function initialFallbackState<F extends FallbackFields>(emptyFallback: F): FallbackState<F> {
  return { mode: 'search', primary: '', fallback: blank(emptyFallback) }
}

export function fallbackStepReducer<F extends FallbackFields>(
  state: FallbackState<F>,
  action: FallbackAction<F>
): FallbackState<F> {
  switch (action.type) {
    case 'primary':
      return { ...state, primary: action.value }
    case 'fallback':
      return { ...state, fallback: { ...state.fallback, ...action.patch } }
    case 'open':
      return canOpen(state) ? { ...state, mode: 'manual' } : state
    case 'back':
      return { ...state, mode: 'search', fallback: blank(state.fallback) }
    case 'reset':
      return { mode: 'search', primary: '', fallback: blank(state.fallback) }
  }
}

export function canOpen(state: FallbackState<FallbackFields>): boolean {
  return state.mode === 'search' && state.primary.trim() !== ''
}

/** The forward/back toggle: `Manual →` only while the primary has text, `← Search` always in manual. */
export function toggleVisible(state: FallbackState<FallbackFields>): boolean {
  return state.mode === 'manual' || canOpen(state)
}

/** Required fallback fields that are still blank. Every field is required unless `required` says otherwise. */
export function missingFields<F extends FallbackFields>(
  state: FallbackState<F>,
  required: readonly (keyof F & string)[] = Object.keys(state.fallback)
): (keyof F & string)[] {
  return required.filter((k) => state.fallback[k].trim() === '')
}

export function canCommit<F extends FallbackFields>(
  state: FallbackState<F>,
  required?: readonly (keyof F & string)[]
): boolean {
  return state.mode === 'manual' && state.primary.trim() !== '' && missingFields(state, required).length === 0
}
