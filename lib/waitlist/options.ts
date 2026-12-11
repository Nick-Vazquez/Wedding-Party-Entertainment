export type Option = { key: string; label: string }

export const EVENTS_PER_YEAR = [
  { key: '1-10', label: '1-10' },
  { key: '11-25', label: '11-25' },
  { key: '26-50', label: '26-50' },
  { key: '50+', label: '50+' },
] as const satisfies readonly Option[]

export const EVENT_TYPES = [
  { key: 'wedding', label: 'Weddings' },
  { key: 'corporate', label: 'Corporate' },
  { key: 'private', label: 'Private parties' },
  { key: 'school', label: 'School & prom' },
  { key: 'mitzvah_quince', label: 'Mitzvahs & quinceañeras' },
  { key: 'club', label: 'Bars & clubs' },
  { key: 'other', label: 'Other' },
] as const satisfies readonly Option[]

export const DJ_SOFTWARE = [
  { key: 'serato', label: 'Serato' },
  { key: 'rekordbox', label: 'rekordbox' },
  { key: 'virtualdj', label: 'Virtual DJ' },
  { key: 'traktor', label: 'Traktor' },
  { key: 'engine', label: 'Engine DJ' },
  { key: 'djay', label: 'djay' },
  { key: 'other', label: 'Other' },
] as const satisfies readonly Option[]

type Keys<T extends readonly Option[]> = { [K in keyof T]: T[K]['key'] }

// Non-empty tuples for z.enum.
export const EVENTS_PER_YEAR_KEYS = EVENTS_PER_YEAR.map((o) => o.key) as unknown as Keys<
  typeof EVENTS_PER_YEAR
>
export const EVENT_TYPE_KEYS = EVENT_TYPES.map((o) => o.key) as unknown as Keys<typeof EVENT_TYPES>
export const DJ_SOFTWARE_KEYS = DJ_SOFTWARE.map((o) => o.key) as unknown as Keys<typeof DJ_SOFTWARE>
