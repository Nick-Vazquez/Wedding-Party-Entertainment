# Table Finder App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a guest-facing table/seating lookup app on top of the existing
DJ trivia codebase: planners manage a guest list + per-table floorplans,
guests fuzzy-search their own name on `/find/[eventCode]` and get a table +
map, remembered on their device for the night.

**Architecture:** This plan builds on the implementation currently in the
`dj-trivia-sdd` worktree (Next.js App Router + Supabase), reusing its
`events`/`tables` schema, `createClient()` helpers, and inline-server-action
page style verbatim rather than re-deriving them. New write paths (guest
CRUD, floorplan upload) are server actions on the existing `/dj/[eventId]`
page, matching how tables/questions are already managed there. New
guest-facing reads (search-as-you-type, cached-identity lookup) are API
routes fetched from a client component, matching the existing
`/api/answers` + `PlayClient` pattern — not server actions, since they're
imperative client calls, not form submissions. Fuzzy matching is a Postgres
`pg_trgm` trigram similarity function; the guest device's "remembered for
the night" state is plain `localStorage`, scoped per event, mirroring
`PlayClient`'s existing `tableStorageKey` pattern.

**Tech Stack:** Next.js (App Router, TypeScript) — same install as the
existing repo. Supabase (Postgres, Storage, Auth via `@supabase/ssr`,
`pg_trgm` extension). Vitest for the one pure-domain unit test, matching
this repo's actual test coverage (DB layer, API routes, and UI are
hand-verified against a local Supabase instance, same as the trivia app's
`answers`/`sessions`/`questions` layers — no `.test.ts` files exist for
those today).

**Spec:** `docs/superpowers/specs/2026-11-30-table-finder-design.md`

## Global Constraints

- `tables` is the same row set the trivia app already writes — this
  migration only adds a `floorplan_url` column, never recreates or drops
  the table.
- `guests` has **no public SELECT RLS policy**. All anon (guest-facing)
  reads go through the two `security definer` functions added in Task 2
  (`search_guests`, `get_guest_by_id`) — never add a direct `for select
  using (true)` policy on `guests`, which would let any anon client dump
  the full guest list + table assignments via PostgREST (the same class of
  leak the trivia app's own migration `0003` fixed for `questions`).
- `events.join_code` (already exposed via `lib/db/eventsByJoinCode.ts`) is
  reused verbatim as `[eventCode]` — no second code space, no new column.
- Floorplan images live in a public Supabase Storage bucket named
  `floorplans`, uploaded to UUID-keyed object paths — never the literal
  `tableId` — so paths aren't guessable. No signed URLs.
- A single strong fuzzy match still renders as a pick in a results list,
  never an auto-redirect.
- Guest fast-path identity is `localStorage` only, keyed per `eventCode`
  (same reasoning as `PlayClient`'s `tableStorageKey`) — no guest accounts,
  no cross-device identity.
- Node 20+, npm, Supabase CLI for local dev DB (`supabase start`,
  `supabase db reset` to apply new migrations).

## Review Focus

- Guest types a blank or 1-character query — must not run a full-table
  fuzzy scan or return junk matches. Covered in Task 1 (`buildSearchParams`
  returns `null`) and exercised live in Task 9.
- Guest name contains an apostrophe/quote (e.g. "O'Brien") — must round-trip
  through the parameterized `search_guests`/`get_guest_by_id` RPC calls,
  never string-concatenated SQL. Covered in Task 2/3, exercised in Task 9.
- A device's cached `guestId` no longer exists (planner deleted that
  guest) — `/api/guests/[guestId]` must 404, and `FindClient` must clear the
  cache and fall back to the search box, not crash or show stale data.
  Covered in Task 7/8, exercised in Task 9.
- A guest matches but has no `table_id` yet (planner hasn't assigned a
  table) — result view must say "No table assigned yet," not throw on a
  null table lookup. Covered in Task 7/8, exercised in Task 9.
- A guest's table has no `floorplan_url` yet — view must show "Map coming
  soon," not a broken image. Covered in Task 7/8, exercised in Task 9.

---

## File Structure

```
lib/domain/fuzzySearch.ts               # search-param construction + threshold (pure) — new
supabase/migrations/0004_table_finder.sql  # new
lib/db/guests.ts                        # guest CRUD + fuzzy search — new
lib/db/tables.ts                        # + getTableById, updateTableFloorplanUrl — modify
lib/storage/floorplans.ts               # floorplan upload -> public URL — new
app/dj/[eventId]/page.tsx               # + Guests section, + floorplan upload per table — modify
app/api/guests/search/route.ts          # GET fuzzy search — new
app/api/guests/[guestId]/route.ts       # GET cached-identity lookup — new
app/find/[eventCode]/page.tsx           # guest entry point — new
app/find/[eventCode]/FindClient.tsx     # search box / cached result view — new
```

---

### Task 1: Fuzzy-search param construction (pure domain)

**Files:**
- Create: `lib/domain/fuzzySearch.ts`
- Test: `lib/domain/fuzzySearch.test.ts`

**Interfaces:**
- Produces: `buildSearchParams(eventId: string, rawQuery: string): { eventId: string; query: string; threshold: number; limit: number } | null` — `null` when the trimmed query is under 2 characters; otherwise `threshold: 0.3`, `limit: 5`, `query` trimmed. Consumed by Task 3's `searchGuests` and Task 7's search route.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { buildSearchParams } from './fuzzySearch'

describe('buildSearchParams', () => {
  it('returns null for a blank query', () => {
    expect(buildSearchParams('evt1', '   ')).toBeNull()
  })

  it('returns null for a single-character query', () => {
    expect(buildSearchParams('evt1', 'j')).toBeNull()
  })

  it('trims and applies default threshold/limit', () => {
    expect(buildSearchParams('evt1', '  Jon ')).toEqual({
      eventId: 'evt1', query: 'Jon', threshold: 0.3, limit: 5,
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail** — `npx vitest run lib/domain/fuzzySearch.test.ts` — Expected: FAIL with "buildSearchParams not defined"
- [ ] **Step 3: Implement**

```ts
// lib/domain/fuzzySearch.ts
export function buildSearchParams(eventId: string, rawQuery: string) {
  const query = rawQuery.trim()
  if (query.length < 2) return null
  return { eventId, query, threshold: 0.3, limit: 5 }
}
```

- [ ] **Step 4: Run tests to verify they pass** — `npx vitest run lib/domain/fuzzySearch.test.ts` — Expected: PASS
- [ ] **Step 5: Commit**

```bash
git add lib/domain/fuzzySearch.ts lib/domain/fuzzySearch.test.ts
git commit -m "feat: add fuzzy search param construction"
```

---

### Task 2: Database migration — guests, floorplan_url, pg_trgm, storage bucket

**Files:**
- Create: `supabase/migrations/0004_table_finder.sql`

**Interfaces:**
- Produces: `guests(id, event_id, name, table_id)` table; `tables.floorplan_url`
  column; `pg_trgm` extension + GIN trigram index on `guests.name`;
  `search_guests(p_event_id, p_query, p_threshold, p_limit)` and
  `get_guest_by_id(p_guest_id, p_event_id)` security-definer SQL functions;
  a public `floorplans` Storage bucket with read/write policies. Consumed
  by Task 3, Task 4, Task 5.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0004_table_finder.sql
create extension if not exists pg_trgm;

alter table tables add column floorplan_url text;

create table guests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  name text not null,
  table_id uuid references tables(id) on delete set null
);

create index guests_name_trgm_idx on guests using gin (name gin_trgm_ops);

alter table guests enable row level security;

create policy "dj manages own guests" on guests for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));

-- C-style (matching 0003's correct_choice_index fix): no public select policy
-- on the base table. Guest-facing reads go only through these two
-- security-definer functions, so an anon client can't dump the full guest
-- list/table assignments via PostgREST — only bounded search results or a
-- single already-known guest scoped to its own event.
create or replace function search_guests(p_event_id uuid, p_query text, p_threshold real, p_limit integer)
returns table (id uuid, name text, table_id uuid, table_label text, similarity real)
language sql stable security definer set search_path = public
as $$
  select g.id, g.name, g.table_id, t.label as table_label,
         similarity(g.name, p_query) as similarity
  from guests g
  left join tables t on t.id = g.table_id
  where g.event_id = p_event_id
    and similarity(g.name, p_query) > p_threshold
  order by similarity(g.name, p_query) desc
  limit p_limit;
$$;

create or replace function get_guest_by_id(p_guest_id uuid, p_event_id uuid)
returns table (id uuid, name text, table_id uuid)
language sql stable security definer set search_path = public
as $$
  select id, name, table_id
  from guests
  where id = p_guest_id and event_id = p_event_id;
$$;

grant execute on function search_guests(uuid, text, real, integer) to anon, authenticated;
grant execute on function get_guest_by_id(uuid, uuid) to anon, authenticated;

insert into storage.buckets (id, name, public)
values ('floorplans', 'floorplans', true)
on conflict (id) do nothing;

create policy "public reads floorplans" on storage.objects
  for select using (bucket_id = 'floorplans');

create policy "authenticated uploads floorplans" on storage.objects
  for insert to authenticated with check (bucket_id = 'floorplans');

create policy "authenticated replaces floorplans" on storage.objects
  for update to authenticated using (bucket_id = 'floorplans');
```

- [ ] **Step 2: Apply locally** — `supabase db reset` (or `supabase migration up`)
- [ ] **Step 3: Smoke-check in the local SQL console** — `select similarity('Jonathan', 'Jon');` returns a value > 0; `select * from search_guests(gen_random_uuid(), 'x', 0.3, 5);` returns an empty set without error (proves the function and grants are valid even with no matching rows).
- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0004_table_finder.sql
git commit -m "feat: add guests table, floorplan_url column, pg_trgm search functions"
```

---

### Task 3: Guests data layer

**Files:**
- Create: `lib/db/guests.ts`

**Interfaces:**
- Consumes: `createClient()` from `lib/supabase/serverClient` (existing),
  `buildSearchParams` return type (Task 1), `search_guests`/`get_guest_by_id`
  (Task 2).
- Produces: `createGuest(eventId, name, tableId)`, `updateGuest(guestId,
  { name, tableId })`, `deleteGuest(guestId)`, `listGuestsForEvent(eventId):
  Promise<{id,name,tableId}[]>`, `searchGuests(params): Promise<GuestMatch[]>`
  where `GuestMatch = { id, name, tableId, tableLabel, similarity }`,
  `getGuestByIdForEvent(guestId, eventId): Promise<{id,name,tableId} | null>`.
  Consumed by Task 6 (planner UI) and Task 7 (API routes).

- [ ] **Step 1: Implement**

```ts
// lib/db/guests.ts
import { createClient } from '@/lib/supabase/serverClient'
import { buildSearchParams } from '@/lib/domain/fuzzySearch'

export async function createGuest(eventId: string, name: string, tableId: string | null) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('guests')
    .insert({ event_id: eventId, name, table_id: tableId })
    .select('id')
    .single()

  if (error) throw error
  return { id: data.id }
}

export async function updateGuest(guestId: string, patch: { name: string; tableId: string | null }) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('guests')
    .update({ name: patch.name, table_id: patch.tableId })
    .eq('id', guestId)
  if (error) throw error
}

export async function deleteGuest(guestId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('guests').delete().eq('id', guestId)
  if (error) throw error
}

export async function listGuestsForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('guests')
    .select('id, name, table_id')
    .eq('event_id', eventId)
    .order('name')

  if (error) throw error
  return data.map((g) => ({ id: g.id, name: g.name, tableId: g.table_id as string | null }))
}

export type GuestMatch = { id: string; name: string; tableId: string | null; tableLabel: string | null; similarity: number }

// C-style: both reads below call security-definer RPC functions (migration
// 0004), never `.from('guests').select()` directly — see Global Constraints.
export async function searchGuests(params: NonNullable<ReturnType<typeof buildSearchParams>>): Promise<GuestMatch[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('search_guests', {
    p_event_id: params.eventId,
    p_query: params.query,
    p_threshold: params.threshold,
    p_limit: params.limit,
  })

  if (error) throw error
  return (data ?? []).map((row: { id: string; name: string; table_id: string | null; table_label: string | null; similarity: number }) => ({
    id: row.id,
    name: row.name,
    tableId: row.table_id,
    tableLabel: row.table_label,
    similarity: row.similarity,
  }))
}

export async function getGuestByIdForEvent(guestId: string, eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_guest_by_id', {
    p_guest_id: guestId,
    p_event_id: eventId,
  })

  if (error) throw error
  const row = data?.[0]
  if (!row) return null
  return { id: row.id, name: row.name, tableId: row.table_id as string | null }
}
```

- [ ] **Step 2: Manually verify against local Supabase** — with `supabase start`, insert a few guests (including one with an apostrophe, e.g. "Siobhan O'Brien") via the SQL console or a scratch script, then confirm `searchGuests({ eventId, query: 'Jon', threshold: 0.3, limit: 5 })` ranks sensibly and `searchGuests` with the apostrophe name as query doesn't error (pins the Review Focus apostrophe case now; re-exercised end-to-end in Task 9).
- [ ] **Step 3: Commit**

```bash
git add lib/db/guests.ts
git commit -m "feat: add guests data layer"
```

---

### Task 4: Tables data layer additions

**Files:**
- Modify: `lib/db/tables.ts`

**Interfaces:**
- Consumes: `createClient()` (existing), `tables.floorplan_url` (Task 2).
- Produces: `getTableById(tableId): Promise<{id,label,floorplanUrl} | null>`,
  `updateTableFloorplanUrl(tableId, url): Promise<void>`; `listTablesForEvent`
  now also returns `floorplanUrl` per row. Consumed by Task 6, Task 7.

- [ ] **Step 1: Implement**

```ts
// lib/db/tables.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function createTable(eventId: string, label: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('tables')
    .insert({ event_id: eventId, label })
    .select('id')
    .single()

  if (error) throw error
  return { id: data.id }
}

export async function listTablesForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('tables')
    .select('id, label, floorplan_url')
    .eq('event_id', eventId)
    .order('label')

  if (error) throw error
  return data.map((t) => ({ id: t.id, label: t.label, floorplanUrl: t.floorplan_url as string | null }))
}

export async function getTableById(tableId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('tables')
    .select('id, label, floorplan_url')
    .eq('id', tableId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return { id: data.id, label: data.label, floorplanUrl: data.floorplan_url as string | null }
}

export async function updateTableFloorplanUrl(tableId: string, url: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('tables').update({ floorplan_url: url }).eq('id', tableId)
  if (error) throw error
}
```

- [ ] **Step 2: Confirm existing callers still compile** — `listTablesForEvent` is also used by `app/play/[sessionCode]/page.tsx` and `app/display/[sessionCode]/page.tsx`; the added `floorplanUrl` field is additive, so no changes needed there. Run `npx tsc --noEmit` to confirm.
- [ ] **Step 3: Commit**

```bash
git add lib/db/tables.ts
git commit -m "feat: add floorplan fields to tables data layer"
```

---

### Task 5: Floorplan storage upload

**Files:**
- Create: `lib/storage/floorplans.ts`

**Interfaces:**
- Consumes: `createClient()` from `lib/supabase/serverClient`, the
  `floorplans` bucket (Task 2).
- Produces: `uploadFloorplan(file: File): Promise<string>` — uploads to a
  UUID-keyed object path, returns the public URL. Consumed by Task 6.

- [ ] **Step 1: Implement**

```ts
// lib/storage/floorplans.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function uploadFloorplan(file: File): Promise<string> {
  const supabase = await createClient()
  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `${crypto.randomUUID()}.${ext}`

  const { error } = await supabase.storage.from('floorplans').upload(path, file, {
    contentType: file.type,
  })
  if (error) throw error

  const { data } = supabase.storage.from('floorplans').getPublicUrl(path)
  return data.publicUrl
}
```

- [ ] **Step 2: Manually verify** — with `supabase start`, call `uploadFloorplan` with a small fixture image from a scratch script run via `npx tsx` (or exercise it through Task 6's UI once that lands); confirm the returned URL loads the image and the object path is a UUID, not any table identifier.
- [ ] **Step 3: Commit**

```bash
git add lib/storage/floorplans.ts
git commit -m "feat: add floorplan upload to supabase storage"
```

---

### Task 6: Planner guest management + floorplan upload UI

**Files:**
- Modify: `app/dj/[eventId]/page.tsx`

**Interfaces:**
- Consumes: `createGuest`, `updateGuest`, `deleteGuest`, `listGuestsForEvent`
  (Task 3); `listTablesForEvent`, `updateTableFloorplanUrl` (Task 4);
  `uploadFloorplan` (Task 5).
- Produces: a Guests section (list + add/edit/remove forms) and a floorplan
  upload form per table, added to the existing authenticated event-detail
  page, following its existing inline-server-action pattern.

- [ ] **Step 1: Implement**

```tsx
// app/dj/[eventId]/page.tsx
import { createTable, listTablesForEvent, getTableById, updateTableFloorplanUrl } from '@/lib/db/tables'
import { createQuestion, listQuestionsForEvent } from '@/lib/db/questions'
import { getEventById } from '@/lib/db/events'
import { createGuest, updateGuest, deleteGuest, listGuestsForEvent } from '@/lib/db/guests'
import { uploadFloorplan } from '@/lib/storage/floorplans'
import { createClient } from '@/lib/supabase/serverClient'
import { redirect } from 'next/navigation'

export default async function EventDetail({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const event = await getEventById(eventId)
  if (!event || event.djUserId !== userData.user.id) redirect('/dj')

  const tables = await listTablesForEvent(eventId)
  const questions = await listQuestionsForEvent(eventId)
  const guests = await listGuestsForEvent(eventId)

  async function addTableAction(formData: FormData) {
    'use server'
    await createTable(eventId, String(formData.get('label') ?? ''))
    redirect(`/dj/${eventId}`)
  }

  async function addQuestionAction(formData: FormData) {
    'use server'
    const text = String(formData.get('text') ?? '')
    const choices = String(formData.get('choices') ?? '').split(',').map((c) => c.trim())
    const correctChoiceIndex = Number(formData.get('correctChoiceIndex') ?? 0)
    const currentQuestions = await listQuestionsForEvent(eventId)
    await createQuestion(eventId, currentQuestions.length, text, choices, correctChoiceIndex)
    redirect(`/dj/${eventId}`)
  }

  async function uploadFloorplanAction(formData: FormData) {
    'use server'
    const tableId = String(formData.get('tableId') ?? '')
    const file = formData.get('file') as File
    const url = await uploadFloorplan(file)
    await updateTableFloorplanUrl(tableId, url)
    redirect(`/dj/${eventId}`)
  }

  async function addGuestAction(formData: FormData) {
    'use server'
    const name = String(formData.get('name') ?? '')
    const tableId = String(formData.get('tableId') ?? '') || null
    await createGuest(eventId, name, tableId)
    redirect(`/dj/${eventId}`)
  }

  async function updateGuestAction(formData: FormData) {
    'use server'
    const guestId = String(formData.get('guestId') ?? '')
    const name = String(formData.get('name') ?? '')
    const tableId = String(formData.get('tableId') ?? '') || null
    await updateGuest(guestId, { name, tableId })
    redirect(`/dj/${eventId}`)
  }

  async function deleteGuestAction(formData: FormData) {
    'use server'
    await deleteGuest(String(formData.get('guestId') ?? ''))
    redirect(`/dj/${eventId}`)
  }

  return (
    <main>
      <h1>Tables</h1>
      <ul>
        {tables.map((t) => (
          <li key={t.id}>
            {t.label} —{' '}
            {t.floorplanUrl ? <img src={t.floorplanUrl} alt={`${t.label} floorplan`} width={120} /> : 'no map yet'}
            <form action={uploadFloorplanAction}>
              <input type="hidden" name="tableId" value={t.id} />
              <input type="file" name="file" accept="image/*" required />
              <button type="submit">Upload floorplan</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={addTableAction}>
        <input name="label" placeholder="Table label" required />
        <button type="submit">Add table</button>
      </form>

      <h1>Guests</h1>
      <ul>
        {guests.map((g) => (
          <li key={g.id}>
            <form action={updateGuestAction}>
              <input type="hidden" name="guestId" value={g.id} />
              <input name="name" defaultValue={g.name} required />
              <select name="tableId" defaultValue={g.tableId ?? ''}>
                <option value="">Unassigned</option>
                {tables.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <button type="submit">Save</button>
            </form>
            <form action={deleteGuestAction}>
              <input type="hidden" name="guestId" value={g.id} />
              <button type="submit">Remove</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={addGuestAction}>
        <input name="name" placeholder="Guest name" required />
        <select name="tableId" defaultValue="">
          <option value="">Unassigned</option>
          {tables.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <button type="submit">Add guest</button>
      </form>

      <h1>Questions</h1>
      <ol>{questions.map((q) => <li key={q.id}>{q.text}</li>)}</ol>
      <form action={addQuestionAction}>
        <input name="text" placeholder="Question text" required />
        <input name="choices" placeholder="Comma-separated choices" required />
        <input name="correctChoiceIndex" type="number" min="0" required />
        <button type="submit">Add question</button>
      </form>

      <a href={`/dj/${eventId}/session`}>Start session</a>
    </main>
  )
}
```

- [ ] **Step 2: Manually verify** — `npm run dev`, log in as a DJ, add/edit/remove a guest, assign a table, upload a floorplan image, confirm it renders as a thumbnail and the "no map yet" state shows for tables without one.
- [ ] **Step 3: Commit**

```bash
git add "app/dj/[eventId]/page.tsx"
git commit -m "feat: add planner guest management and floorplan upload UI"
```

---

### Task 7: Guest-facing search and lookup API routes

**Files:**
- Create: `app/api/guests/search/route.ts`
- Create: `app/api/guests/[guestId]/route.ts`

**Interfaces:**
- Consumes: `getEventByJoinCode` (existing), `buildSearchParams` (Task 1),
  `searchGuests`, `getGuestByIdForEvent` (Task 3), `getTableById` (Task 4).
- Produces: `GET /api/guests/search?eventCode=&q=` → `{ matches: GuestMatch[] }`;
  `GET /api/guests/[guestId]?eventCode=` → `{ guestName, tableLabel,
  floorplanUrl } | 404`. Consumed by Task 8's `FindClient`.

- [ ] **Step 1: Implement the search route**

```ts
// app/api/guests/search/route.ts
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { searchGuests } from '@/lib/db/guests'
import { buildSearchParams } from '@/lib/domain/fuzzySearch'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const eventCode = url.searchParams.get('eventCode') ?? ''
  const q = url.searchParams.get('q') ?? ''

  const event = await getEventByJoinCode(eventCode)
  if (!event) return Response.json({ error: 'event not found' }, { status: 404 })

  const params = buildSearchParams(event.id, q)
  if (!params) return Response.json({ matches: [] })

  const matches = await searchGuests(params)
  return Response.json({ matches })
}
```

- [ ] **Step 2: Implement the guest-by-id route**

```ts
// app/api/guests/[guestId]/route.ts
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { getGuestByIdForEvent } from '@/lib/db/guests'
import { getTableById } from '@/lib/db/tables'

export async function GET(request: Request, { params }: { params: Promise<{ guestId: string }> }) {
  const { guestId } = await params
  const url = new URL(request.url)
  const eventCode = url.searchParams.get('eventCode') ?? ''

  const event = await getEventByJoinCode(eventCode)
  if (!event) return Response.json({ error: 'event not found' }, { status: 404 })

  // Scope by event_id, not just guestId, so a cached guestId from one event
  // can't be replayed against a different event's code.
  const guest = await getGuestByIdForEvent(guestId, event.id)
  if (!guest) return Response.json({ error: 'guest not found' }, { status: 404 })

  const table = guest.tableId ? await getTableById(guest.tableId) : null

  return Response.json({
    guestName: guest.name,
    tableLabel: table?.label ?? null,
    floorplanUrl: table?.floorplanUrl ?? null,
  })
}
```

- [ ] **Step 3: Manually verify with curl** — `curl 'localhost:3000/api/guests/search?eventCode=ABC123&q=jo'` returns ranked matches; `curl 'localhost:3000/api/guests/<deleted-guest-id>?eventCode=ABC123'` returns 404 (pins the stale-cache Review Focus case).
- [ ] **Step 4: Commit**

```bash
git add app/api/guests
git commit -m "feat: add guest search and lookup API routes"
```

---

### Task 8: Guest-facing find route

**Files:**
- Create: `app/find/[eventCode]/page.tsx`
- Create: `app/find/[eventCode]/FindClient.tsx`

**Interfaces:**
- Consumes: `getEventByJoinCode` (existing); `/api/guests/search`,
  `/api/guests/[guestId]` (Task 7).
- Produces: the guest-facing `/find/[eventCode]` page — cached-identity
  fast path or search box, wired per the design spec's search flow.

- [ ] **Step 1: Implement the server page**

```tsx
// app/find/[eventCode]/page.tsx
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import FindClient from './FindClient'

export default async function FindPage({ params }: { params: Promise<{ eventCode: string }> }) {
  const { eventCode } = await params
  const event = await getEventByJoinCode(eventCode)

  if (!event) {
    return <main><p>Event not found. Check the link and try again.</p></main>
  }

  return <FindClient eventCode={eventCode} />
}
```

- [ ] **Step 2: Implement the client component**

```tsx
// app/find/[eventCode]/FindClient.tsx
'use client'

import { useEffect, useRef, useState } from 'react'

type Match = { id: string; name: string; tableId: string | null; tableLabel: string | null; similarity: number }
type Result = { guestName: string; tableLabel: string | null; floorplanUrl: string | null }
type CachedGuest = { guestId: string; guestName: string }

// Scoped per event, same reasoning as PlayClient's tableStorageKey: a device
// that found its table at a previous event must not silently reuse that
// match here.
function guestStorageKey(eventCode: string) {
  return `guestId:${eventCode}`
}

export default function FindClient({ eventCode }: { eventCode: string }) {
  const [cached, setCached] = useState<CachedGuest | null>(() => {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(guestStorageKey(eventCode))
    return raw ? (JSON.parse(raw) as CachedGuest) : null
  })
  const [result, setResult] = useState<Result | null>(null)
  const [staleChecked, setStaleChecked] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!cached) { setStaleChecked(true); return }
    fetch(`/api/guests/${cached.guestId}?eventCode=${encodeURIComponent(eventCode)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Result | null) => {
        if (!data) {
          window.localStorage.removeItem(guestStorageKey(eventCode))
          setCached(null)
        } else {
          setResult(data)
        }
      })
      .finally(() => setStaleChecked(true))
  }, [cached, eventCode])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (query.trim().length < 2) { setMatches([]); return }
    debounceRef.current = setTimeout(() => {
      fetch(`/api/guests/search?eventCode=${encodeURIComponent(eventCode)}&q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((data) => setMatches(data.matches ?? []))
    }, 250)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query, eventCode])

  function pickMatch(match: Match) {
    const guest: CachedGuest = { guestId: match.id, guestName: match.name }
    window.localStorage.setItem(guestStorageKey(eventCode), JSON.stringify(guest))
    setCached(guest)
    setResult(null)
  }

  function searchAnotherName() {
    window.localStorage.removeItem(guestStorageKey(eventCode))
    setCached(null)
    setResult(null)
    setQuery('')
    setMatches([])
  }

  if (!staleChecked) return <main><p>Loading...</p></main>

  if (cached && result) {
    return (
      <main>
        <h1>{result.guestName}</h1>
        {result.tableLabel ? <p>Table: {result.tableLabel}</p> : <p>No table assigned yet.</p>}
        {result.tableLabel && (result.floorplanUrl
          ? <img src={result.floorplanUrl} alt={`${result.tableLabel} floorplan`} />
          : <p>Map coming soon.</p>)}
        <button onClick={searchAnotherName}>Not you? Search another name</button>
      </main>
    )
  }

  return (
    <main>
      <h1>Find your table</h1>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type your name" />
      <ul>
        {matches.map((m) => (
          <li key={m.id}>
            <button onClick={() => pickMatch(m)}>{m.name} — {m.tableLabel ?? 'unassigned'}</button>
          </li>
        ))}
      </ul>
      {query.trim().length >= 2 && matches.length === 0 && <p>No match, try again.</p>}
    </main>
  )
}
```

- [ ] **Step 3: Manually verify** — open `/find/[eventCode]` for a seeded event, search a typo'd name, pick a match, reload the page and confirm the fast path shows the cached result, click "search another name" and confirm it clears back to the search box.
- [ ] **Step 4: Commit**

```bash
git add app/find
git commit -m "feat: add guest-facing table finder route"
```

---

### Task 9: End-to-end manual verification pass

**Files:** none (verification only, no code changes)

- [ ] **Step 1: Run through the full Review Focus list against a real local Supabase instance**

With `supabase start` and `npm run dev` running, seed one event with guests
(including one with an apostrophe in the name and two with identical first
names at different tables) and confirm each of the five Review Focus
scenarios holds against the live app, not just the unit test:
1. Type a single character into the search box → no results flash, no
   network call fires for a 1-char query.
2. Search "O'Brien" (or the apostrophe'd name you seeded) → it appears in
   results with no server error.
3. Pick a match, then delete that guest from the planner UI, then reload
   `/find/[eventCode]` on the same device → falls back to the search box,
   not a crash.
4. Create a guest with no table assigned, match them → "No table assigned
   yet" renders, no broken lookup.
5. Match a guest whose table has no floorplan uploaded → "Map coming soon"
   renders, not a broken `<img>`.

- [ ] **Step 2: Record results**

If any scenario fails, file it as a fix task before considering this done —
do not relax the Review Focus list to match broken behavior.
