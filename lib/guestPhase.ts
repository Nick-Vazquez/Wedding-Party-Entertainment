import { resolvePhase } from '@/lib/domain/eventPhase'
import type { EventConfig } from '@/lib/domain/eventConfig'

// The server's clock decides the phase; `now` lets the client time the next change against it.
export function currentPhase({ startsAt, branding }: Pick<EventConfig, 'startsAt' | 'branding'>) {
  const now = Date.now()
  return { ...resolvePhase({ startsAt, override: branding.phaseOverride, now }), now }
}
