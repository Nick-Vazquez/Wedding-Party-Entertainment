// S10 layout tiers. Breakpoints match Tailwind's `lg` (64rem) and `xl` (80rem).
export type Tier = 'phone' | 'desktop' | 'wide'

export const DESKTOP_QUERY = '(min-width: 1024px)'
export const WIDE_QUERY = '(min-width: 1280px)'

export function tierForWidth(px: number): Tier {
  if (px < 1024) return 'phone'
  if (px < 1280) return 'desktop'
  return 'wide'
}
