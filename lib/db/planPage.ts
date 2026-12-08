import { loadForToken } from '@/lib/db/questionnaires'
import { hashPlanToken } from '@/lib/domain/planToken'
import { toPlanPage, type PlanPage } from '@/lib/domain/planPage'
import { createClient } from '@/lib/supabase/serverClient'

// null for a malformed, unknown or turned-off link, all alike. A malformed one never
// reaches the database.
export async function loadPlanPage(token: string): Promise<PlanPage | null> {
  const hash = hashPlanToken(token)
  if (!hash) return null
  const view = await loadForToken(await createClient(), hash)
  return view ? toPlanPage(view) : null
}
