import { z } from 'zod'

// Shared by the setup pane and guest pages. Give every field added here its own
// `.catch(default)`, so one bad value doesn't reset the rest.
export const brandingSchema = z.object({
  // Hides requester names on the guest list and display. UI only; the DJ always sees them.
  showRequesterNames: z.boolean().catch(false),
  showDjFooter: z.boolean().default(true).catch(true),
})

export type Branding = z.infer<typeof brandingSchema>

export function parseBranding(raw: unknown): Branding {
  const result = brandingSchema.safeParse(raw)
  return result.success ? result.data : brandingSchema.parse({})
}
