import { z } from 'zod'
import type { PlanningTemplate } from './planningTemplates'
import { VENDORS, type RunOfShowItem, type Vendor } from './runOfShow'

export type TemplateItem = {
  title: string
  momentKey: string | null
  durationMinutes: number | null
  pinned: boolean
  vendors: Vendor[]
}

const MAX_MINUTE = 2879

const itemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  momentKey: z.string().regex(/^[a-z0-9_]{1,60}$/).nullable().catch(null),
  durationMinutes: z.number().int().min(0).nullable().catch(null),
  pinned: z.boolean().catch(false),
  vendors: z
    .array(z.unknown())
    .catch([])
    .transform((vs) => {
      const out: Vendor[] = []
      for (const v of vs) {
        if ((VENDORS as readonly unknown[]).includes(v) && !out.includes(v as Vendor)) out.push(v as Vendor)
      }
      return out
    }),
})

// Never throws: junk bodies become empty, invalid items are dropped, and items repeating an
// earlier momentKey are dropped (moment_key is unique per event).
export const runOfShowTemplateBodySchema = z.unknown().transform((raw): { items: TemplateItem[] } => {
  const rawItems =
    raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)
      ? (raw as { items: unknown[] }).items
      : []
  const items: TemplateItem[] = []
  const seen = new Set<string>()
  for (const r of rawItems) {
    const p = itemSchema.safeParse(r)
    if (!p.success) continue
    if (p.data.momentKey !== null) {
      if (seen.has(p.data.momentKey)) continue
      seen.add(p.data.momentKey)
    }
    items.push(p.data)
  }
  return { items }
})

const item = (
  title: string,
  momentKey: string,
  durationMinutes: number,
  vendors: Vendor[] = [],
  pinned = false
): TemplateItem => ({ title, momentKey, durationMinutes, pinned, vendors })

export const STANDARD_WEDDING: PlanningTemplate<{ items: TemplateItem[] }> = {
  id: null,
  kind: 'run_of_show',
  name: 'Standard wedding',
  builtIn: true,
  body: {
    items: [
      item('Cocktail hour', 'cocktail_hour', 60, ['catering']),
      item('Grand entrance', 'grand_entrance', 10, ['photo', 'video', 'coordinator']),
      item('Welcome / blessing', 'welcome', 5),
      item('First dance', 'first_dance', 5, ['photo', 'video']),
      item('Dinner', 'dinner', 75, ['catering'], true),
      item('Toasts', 'toasts', 20, ['photo', 'video']),
      item('Parent dance', 'parent_dance_1', 5, ['photo', 'video']),
      item('Parent dance', 'parent_dance_2', 5, ['photo', 'video']),
      item('Cake cutting', 'cake_cutting', 10, ['photo', 'catering']),
      item('Open dancing', 'open_dancing', 90),
      item('Bouquet and garter toss', 'bouquet_garter', 10, ['photo']),
      item('Last dance', 'last_dance', 5, ['photo', 'video']),
      item('Send-off', 'send_off', 15, ['photo', 'video', 'coordinator']),
    ],
  },
}

export const INSERTABLE_MOMENTS: TemplateItem[] = [
  item('Processional', 'processional', 10, ['photo', 'video', 'coordinator', 'officiant']),
  item('Recessional', 'recessional', 5, ['photo', 'video', 'coordinator', 'officiant']),
  item('Hora', 'hora', 10, ['photo', 'video']),
  item('Money dance', 'money_dance', 10, ['photo', 'video']),
  item('Anniversary dance', 'anniversary_dance', 5, ['photo', 'video']),
  item('Sparkler exit', 'sparkler_exit', 10, ['photo', 'video', 'coordinator']),
]

export function templateFromItems(items: RunOfShowItem[]): { items: TemplateItem[] } {
  return {
    items: [...items]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({
        title: i.title,
        momentKey: i.momentKey,
        durationMinutes: i.durationMinutes,
        pinned: i.pinned,
        vendors: [...i.vendors],
      })),
  }
}

export function itemsFromTemplate(
  body: { items: TemplateItem[] },
  startMinutes: number | null
): Omit<RunOfShowItem, 'id' | 'updatedAt'>[] {
  let cursor = startMinutes
  return body.items.map((t, position) => {
    const plannedMinutes = cursor === null ? null : Math.min(cursor, MAX_MINUTE)
    if (cursor !== null) cursor += t.durationMinutes ?? 0
    return {
      position,
      title: t.title,
      momentKey: t.momentKey,
      plannedMinutes,
      durationMinutes: t.durationMinutes,
      pinned: t.pinned,
      song: null,
      songNote: null,
      people: [],
      script: null,
      cue: null,
      vendors: [...t.vendors],
      vendorNotes: null,
      djNotes: null,
    }
  })
}
