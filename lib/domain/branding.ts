import { z } from 'zod'
import { PHASE_OVERRIDES } from './eventPhase'

export const ROTATION_SCENES = ['welcome', 'now_playing'] as const
export type RotationScene = (typeof ROTATION_SCENES)[number]

export const MIN_SECONDS = 5
export const MAX_SECONDS = 600
const seconds = (fallback: number) =>
  z.number().int().min(MIN_SECONDS).max(MAX_SECONDS).default(fallback).catch(fallback)

// Shared by the setup pane and guest pages. Give every field added here its own
// `.catch(default)`, so one bad value doesn't reset the rest.
export const brandingSchema = z.object({
  // Hides requester names on the guest list and display. UI only; the DJ always sees them.
  showRequesterNames: z.boolean().catch(false),
  showDjFooter: z.boolean().default(true).catch(true),
  // Guest pages before the event. `showRequesterNames` above covers the live phase only.
  phaseOverride: z.enum(PHASE_OVERRIDES).default('auto').catch('auto'),
  // After the end, the recap moves to its password-protected URL (0048).
  keepRecapPrivate: z.boolean().default(false).catch(false),
  seatingPublished: z.boolean().default(false).catch(false),
  preEventRequesterNames: z.boolean().default(false).catch(false),
  // Big screen defaults.
  rotationScenes: z.array(z.enum(ROTATION_SCENES)).min(1).default([...ROTATION_SCENES]).catch([...ROTATION_SCENES]),
  welcomeSeconds: seconds(20),
  nowPlayingSeconds: seconds(20),
  announcementSeconds: seconds(60),
})

export type Branding = z.infer<typeof brandingSchema>

export function parseBranding(raw: unknown): Branding {
  const result = brandingSchema.safeParse(raw)
  return result.success ? result.data : brandingSchema.parse({})
}
