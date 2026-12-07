import { loadPlanPage } from '@/lib/db/planPage'
import { loadForToken, saveAnswers } from '@/lib/db/questionnaires'
import { hashPlanToken } from '@/lib/domain/planToken'
import { validateAnswers } from '@/lib/domain/questionnaire'
import { readCappedText } from '@/lib/http/readCappedText'
import { createClient } from '@/lib/supabase/serverClient'
import { planResponse, planServerError } from './respond'

type Ctx = { params: Promise<{ token: string }> }

// Twice the 64 KB answers cap, so JSON escaping of valid answers never trips it.
const MAX_BODY_BYTES = 128 * 1024

export async function GET(_request: Request, { params }: Ctx) {
  const { token } = await params
  try {
    const page = await loadPlanPage(token)
    return page ? planResponse('ok', page) : planResponse('inactive')
  } catch (e) {
    return planServerError('load', e)
  }
}

// Replaces the whole answers object. Only the parsed answers are stored, never the body.
export async function PUT(request: Request, { params }: Ctx) {
  const hash = hashPlanToken((await params).token)
  if (!hash) return planResponse('inactive')

  const text = await readCappedText(request, MAX_BODY_BYTES).catch(() => null)
  if (text === null) return planResponse('invalid', {}, 413)
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return planResponse('invalid')
  }

  try {
    const supabase = await createClient()
    const view = await loadForToken(supabase, hash)
    if (!view) return planResponse('inactive')
    if (view.locked) return planResponse('locked')
    const result = validateAnswers(view.questions, raw)
    if (!result.ok) return planResponse('invalid')
    return planResponse(await saveAnswers(supabase, hash, result.answers))
  } catch (e) {
    return planServerError('save', e)
  }
}
