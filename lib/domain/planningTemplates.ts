import { z } from 'zod'

export type TemplateKind = 'run_of_show' | 'questionnaire'

export type PlanningTemplate<B> = {
  id: string | null
  kind: TemplateKind
  name: string
  body: B
  builtIn: boolean
}

const rowSchema = z.object({
  id: z.string(),
  kind: z.string(),
  name: z.string().min(1).max(80),
  body: z.unknown(),
})

// Invalid rows (wrong kind, bad name, body failing the schema) are dropped, never fatal.
export function parseTemplates<B>(
  rows: unknown[],
  kind: TemplateKind,
  bodySchema: z.ZodType<B>
): PlanningTemplate<B>[] {
  const out: PlanningTemplate<B>[] = []
  for (const row of rows) {
    const parsed = rowSchema.safeParse(row)
    if (!parsed.success || parsed.data.kind !== kind) {
      console.error('Skipping invalid planning template row', row)
      continue
    }
    const body = bodySchema.safeParse(parsed.data.body)
    if (!body.success) {
      console.error('Skipping planning template with invalid body', parsed.data.id)
      continue
    }
    out.push({ id: parsed.data.id, kind, name: parsed.data.name, body: body.data, builtIn: false })
  }
  return out
}

export function templatesFor<B>(
  builtIns: PlanningTemplate<B>[],
  saved: PlanningTemplate<B>[]
): PlanningTemplate<B>[] {
  return [...builtIns, ...saved]
}
