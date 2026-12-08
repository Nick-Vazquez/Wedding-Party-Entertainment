import type { PlanWriteResult } from '@/lib/db/questionnaires'

// Shared by the couple's plan routes. Never log the token or the request URL here.
const HTTP: Record<PlanWriteResult, number> = { ok: 200, locked: 409, inactive: 404, invalid: 400 }
const NO_STORE = { 'Cache-Control': 'no-store' }

export function planResponse(status: PlanWriteResult, body: object = {}, httpStatus = HTTP[status]): Response {
  return Response.json({ ...body, status }, { status: httpStatus, headers: NO_STORE })
}

export function planServerError(what: string, err: unknown): Response {
  console.error(`plan: ${what} failed`, err instanceof Error ? err.message : 'unknown error')
  return Response.json({ error: 'SERVER_ERROR' }, { status: 500, headers: NO_STORE })
}
