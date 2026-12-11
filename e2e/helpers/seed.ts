// Shared e2e data-seeding/teardown primitives. Uses the secret key (the
// non-JWT replacement for service_role, see supabase status -o env) to bypass
// RLS entirely (same blast radius as scripts/seedEvent.ts's direct-pg
// approach) so each test can stand up an isolated event/DJ/tables/guests
// without going through the real DJ-auth or form flows. Never point this at
// a production project.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { generateJoinCode } from '../../lib/domain/joinCode'
import { generatePlanToken } from '../../lib/domain/planToken'
import { STANDARD_WEDDING_QUESTIONNAIRE } from '../../lib/domain/questionnaireTemplates'

let client: SupabaseClient | undefined

function serviceClient(): SupabaseClient {
  if (client) return client

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL')

  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!secretKey) throw new Error('Missing SUPABASE_SECRET_KEY')

  client = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  return client
}

export type SeededTable = { id: string; label: string }

export type SeededEvent = {
  eventId: string
  joinCode: string
  djUserId: string
  djEmail: string
  tables: SeededTable[]
}

export type SeededQuestion = {
  id: string
  order: number
  choices: string[]
  correctChoiceIndex: number
}

// The before-user-created auth hook rejects emails without an approved waitlist row.
export async function approveEmail(email: string): Promise<void> {
  const { error } = await serviceClient()
    .from('waitlist_signups')
    .upsert(
      { email: email.toLowerCase(), name: 'e2e', captcha: 'v3', approved_at: new Date().toISOString() },
      { onConflict: 'email' },
    )
  if (error) throw error
}

export async function removeWaitlistEmail(email: string): Promise<void> {
  const { error } = await serviceClient().from('waitlist_signups').delete().eq('email', email.toLowerCase())
  if (error) throw error
}

// Creates a fresh DJ auth user + event + N tables, all isolated to this test.
// Pass teardownEvent(result) in an afterEach/finally to remove every trace.
export async function seedEvent(opts: { tableCount?: number } = {}): Promise<SeededEvent> {
  const supabase = serviceClient()
  const tableCount = opts.tableCount ?? 2

  const email = `e2e-dj-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`
  await approveEmail(email)
  const { data: userData, error: userError } = await supabase.auth.admin.createUser({
    email,
    email_confirm: true,
  })
  if (userError) throw userError
  const djUserId = userData.user.id

  const joinCode = generateJoinCode()
  const { data: eventData, error: eventError } = await supabase
    .from('events')
    .insert({ name: `e2e event ${joinCode}`, dj_user_id: djUserId, join_code: joinCode })
    .select('id, join_code')
    .single()
  if (eventError) throw eventError

  const tables: SeededTable[] = []
  for (let i = 0; i < tableCount; i++) {
    const label = `Table ${i + 1}`
    const { data: tableData, error: tableError } = await supabase
      .from('tables')
      .insert({ event_id: eventData.id, label })
      .select('id, label')
      .single()
    if (tableError) throw tableError
    tables.push({ id: tableData.id, label: tableData.label })
  }

  return { eventId: eventData.id, joinCode: eventData.join_code, djUserId, djEmail: email, tables }
}

// Deletes the event (cascades to tables/guests/questions/sessions/answer_votes/
// song_requests/request_votes) then the auth user. Order matters: events.dj_user_id
// has no ON DELETE clause, so deleting the user first while the event still
// references it would fail.
export async function teardownEvent(seeded: { eventId: string; djUserId: string; djEmail?: string }): Promise<void> {
  const supabase = serviceClient()

  const { error: eventError } = await supabase.from('events').delete().eq('id', seeded.eventId)
  if (eventError) throw eventError

  // Also references the user without ON DELETE.
  const { error: tokenError } = await supabase.from('dj_spotify_tokens').delete().eq('dj_user_id', seeded.djUserId)
  if (tokenError) throw tokenError

  const { error: userError } = await supabase.auth.admin.deleteUser(seeded.djUserId)
  if (userError) throw userError

  if (seeded.djEmail) await removeWaitlistEmail(seeded.djEmail)
}

export async function updateSeededEvent(
  eventId: string,
  patch: {
    name?: string
    starts_at?: string
    ended_at?: string | null
    timezone?: string
    subtitle?: string
    enabled_apps?: string[]
    branding?: Record<string, unknown>
  }
): Promise<void> {
  const { error } = await serviceClient().from('events').update(patch).eq('id', eventId)
  if (error) throw error
}

export async function seedGuest(eventId: string, name: string, tableId: string | null = null): Promise<{ id: string }> {
  const supabase = serviceClient()
  const { data, error } = await supabase
    .from('guests')
    .insert({ event_id: eventId, name, table_id: tableId })
    .select('id')
    .single()
  if (error) throw error
  return { id: data.id }
}

export async function seedQuestion(
  eventId: string,
  order: number,
  text: string,
  choices: string[],
  correctChoiceIndex: number
): Promise<SeededQuestion> {
  const supabase = serviceClient()
  const { data, error } = await supabase
    .from('questions')
    .insert({ event_id: eventId, order, text, choices, correct_choice_index: correctChoiceIndex })
    .select('id, order, choices, correct_choice_index')
    .single()
  if (error) throw error
  return { id: data.id, order: data.order, choices: data.choices, correctChoiceIndex: data.correct_choice_index }
}

export async function seedDjProfile(
  djUserId: string,
  profile: { business_name: string; booking_url?: string }
): Promise<void> {
  const { error } = await serviceClient().from('dj_profiles').insert({ dj_user_id: djUserId, ...profile })
  if (error) throw error
}

// Convenience for tests exercising the duplicate-request race directly against
// the DB layer rather than through two concurrent HTTP calls.
export async function seedSongRequest(
  eventId: string,
  track: { id: string; title: string; artist: string }
): Promise<{ id: string }> {
  const supabase = serviceClient()
  const { data, error } = await supabase
    .from('song_requests')
    .insert({ event_id: eventId, spotify_track_id: track.id, title: track.title, artist: track.artist })
    .select('id')
    .single()
  if (error) throw error
  return { id: data.id }
}

export async function seedSession(eventId: string, currentQuestionId: string): Promise<{ id: string }> {
  const { data, error } = await serviceClient()
    .from('sessions')
    .insert({ event_id: eventId, status: 'running', current_question_id: currentQuestionId })
    .select('id')
    .single()
  if (error) throw error
  return { id: data.id }
}

export async function setSessionStatus(sessionId: string, status: 'running' | 'revealed'): Promise<void> {
  const { error } = await serviceClient().from('sessions').update({ status }).eq('id', sessionId)
  if (error) throw error
}

export async function sessionIdForEvent(eventId: string): Promise<string> {
  const { data, error } = await serviceClient().from('sessions').select('id').eq('event_id', eventId).single()
  if (error) throw error
  return data.id
}

export async function setQuestionRevealed(questionId: string, revealed = true): Promise<void> {
  const { error } = await serviceClient()
    .from('questions')
    .update({ revealed_at: revealed ? new Date().toISOString() : null })
    .eq('id', questionId)
  if (error) throw error
}

export async function setGuestTable(guestId: string, tableId: string): Promise<void> {
  const { error } = await serviceClient().from('guests').update({ table_id: tableId }).eq('id', guestId)
  if (error) throw error
}

export async function guestTableId(guestId: string): Promise<string | null> {
  const { data, error } = await serviceClient().from('guests').select('table_id').eq('id', guestId).single()
  if (error) throw error
  return data.table_id
}

export async function seedAnswerVote(vote: { sessionId: string; questionId: string; tableId: string; choiceIndex?: number }): Promise<void> {
  const { error } = await serviceClient().from('answer_votes').insert({
    session_id: vote.sessionId,
    question_id: vote.questionId,
    table_id: vote.tableId,
    voter_id: crypto.randomUUID(),
    choice_index: vote.choiceIndex ?? 0,
  })
  if (error) throw error
}

export async function listVoteTables(sessionId: string): Promise<string[]> {
  const { data, error } = await serviceClient().from('answer_votes').select('table_id').eq('session_id', sessionId)
  if (error) throw error
  return data.map((v) => v.table_id)
}

export async function seedEventSong(
  eventId: string,
  list: 'must_play' | 'do_not_play',
  title: string,
  artist: string
): Promise<{ id: string }> {
  const song = { title, artist, isrc: null, provider: null, providerTrackId: null, albumArtUrl: null }
  const { data, error } = await serviceClient()
    .from('event_songs')
    .insert({ event_id: eventId, list, song, isrc: null, note: null, source: 'dj', position: 0 })
    .select('id')
    .single()
  if (error) throw error
  return { id: data.id }
}

export async function eventSongExists(id: string): Promise<boolean> {
  const { data, error } = await serviceClient().from('event_songs').select('id').eq('id', id).maybeSingle()
  if (error) throw error
  return data !== null
}

export async function seedPlanningTemplate(
  djUserId: string,
  kind: 'run_of_show' | 'questionnaire',
  name: string
): Promise<{ id: string }> {
  const { data, error } = await serviceClient()
    .from('planning_templates')
    .insert({ dj_user_id: djUserId, kind, name, body: {} })
    .select('id')
    .single()
  if (error) throw error
  return { id: data.id }
}

export async function planningTemplateNames(djUserId: string): Promise<string[]> {
  const { data, error } = await serviceClient().from('planning_templates').select('name').eq('dj_user_id', djUserId)
  if (error) throw error
  return data.map((r) => r.name)
}

export async function seedRunOfShowItem(
  eventId: string,
  title: string,
  opts: { position?: number; momentKey?: string | null; fields?: Record<string, unknown> } = {}
): Promise<{ id: string }> {
  const { data, error } = await serviceClient()
    .from('run_of_show_items')
    .insert({ event_id: eventId, title, position: opts.position ?? 0, moment_key: opts.momentKey ?? null, ...opts.fields })
    .select('id')
    .single()
  if (error) throw error
  return { id: data.id }
}

export async function runOfShowRows(
  eventId: string
): Promise<{ id: string; title: string; moment_key: string | null; planned_minutes: number | null; people: unknown }[]> {
  const { data, error } = await serviceClient()
    .from('run_of_show_items')
    .select('id, title, moment_key, planned_minutes, people')
    .eq('event_id', eventId)
    .order('position')
  if (error) throw error
  return data
}

// A questionnaire with the built-in "Standard wedding" questions (stable ids) and a live
// link. Returns the raw token for the /plan URL; only its hash is stored.
export async function seedQuestionnaire(
  eventId: string,
  opts: { questions?: unknown[]; locked?: boolean } = {}
): Promise<{ token: string; questionIds: string[] }> {
  const { token, hash } = generatePlanToken()
  const questions = opts.questions ?? STANDARD_WEDDING_QUESTIONNAIRE.body.questions
  const { error } = await serviceClient()
    .from('questionnaires')
    .insert({
      event_id: eventId,
      title: STANDARD_WEDDING_QUESTIONNAIRE.body.title,
      intro: STANDARD_WEDDING_QUESTIONNAIRE.body.intro,
      questions,
      token_hash: hash,
      token_created_at: new Date().toISOString(),
      locked_at: opts.locked ? new Date().toISOString() : null,
    })
  if (error) throw error
  return { token, questionIds: questions.map((q) => (q as { id: string }).id) }
}

export async function setQuestionnaireLocked(eventId: string, locked: boolean): Promise<void> {
  const { error } = await serviceClient()
    .from('questionnaires')
    .update({ locked_at: locked ? new Date().toISOString() : null })
    .eq('event_id', eventId)
  if (error) throw error
}

export async function questionnaireState(
  eventId: string
): Promise<{ answers: Record<string, unknown>; submitted_at: string | null }> {
  const { data, error } = await serviceClient()
    .from('questionnaires')
    .select('answers, submitted_at')
    .eq('event_id', eventId)
    .single()
  if (error) throw error
  return data
}

export async function questionnaireAppliedAnswers(eventId: string): Promise<Record<string, unknown>> {
  const { data, error } = await serviceClient().from('questionnaires').select('applied_answers').eq('event_id', eventId).single()
  if (error) throw error
  return data.applied_answers
}

// Stands in for the couple's autosave: sets answers and the submitted state.
export async function setQuestionnaireAnswers(eventId: string, answers: Record<string, unknown>): Promise<void> {
  const stamp = new Date().toISOString()
  const { error } = await serviceClient()
    .from('questionnaires')
    .update({ answers, answers_updated_at: stamp, submitted_at: stamp })
    .eq('event_id', eventId)
  if (error) throw error
}

export async function eventSongRows(
  eventId: string
): Promise<{ list: string; title: string; source: string }[]> {
  const { data, error } = await serviceClient().from('event_songs').select('list, song, source').eq('event_id', eventId)
  if (error) throw error
  return data.map((r) => ({ list: r.list, title: (r.song as { title: string }).title, source: r.source }))
}

export async function spotifyTokenRowCount(djUserId: string): Promise<number> {
  const { data, error } = await serviceClient().from('dj_spotify_tokens').select('dj_user_id').eq('dj_user_id', djUserId)
  if (error) throw error
  return data.length
}

export async function seedSpotifyConnection(djUserId: string, scope: string | null): Promise<void> {
  const { error } = await serviceClient()
    .from('dj_spotify_tokens')
    .insert({
      dj_user_id: djUserId,
      access_token: 'e2e-access',
      refresh_token: 'e2e-refresh',
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      scope,
    })
  if (error) throw error
}

export async function seedPreEventRequest(
  eventId: string,
  title: string,
  opts: { status?: 'pending' | 'accepted' | 'played'; preEvent?: boolean; votes?: number } = {}
): Promise<void> {
  const supabase = serviceClient()
  const { data, error } = await supabase
    .from('song_requests')
    .insert({
      event_id: eventId,
      spotify_track_id: crypto.randomUUID(),
      title,
      artist: 'Guest Artist',
      status: opts.status ?? 'accepted',
      pre_event: opts.preEvent ?? true,
    })
    .select('id')
    .single()
  if (error) throw error
  if (!opts.votes) return
  const { error: voteError } = await supabase
    .from('request_votes')
    .insert(Array.from({ length: opts.votes }, () => ({ request_id: data.id, voter_id: crypto.randomUUID() })))
  if (voteError) throw voteError
}
