import { submit } from '@/lib/db/questionnaires'
import { hashPlanToken } from '@/lib/domain/planToken'
import { createClient } from '@/lib/supabase/serverClient'
import { planResponse, planServerError } from '../respond'

type Ctx = { params: Promise<{ token: string }> }

// Required answers are checked in the browser; drafts may be incomplete (spec).
export async function POST(_request: Request, { params }: Ctx) {
  const hash = hashPlanToken((await params).token)
  if (!hash) return planResponse('inactive')
  try {
    return planResponse(await submit(await createClient(), hash))
  } catch (e) {
    return planServerError('submit', e)
  }
}
