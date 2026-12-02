# DJ Live Trivia App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a DJ-run live trivia tool with three synced route groups (DJ control, guest play, public display) backed by Supabase Postgres + Realtime.

**Architecture:** Next.js (App Router) server actions handle all writes (create event/table/question, start session, advance/reveal, submit answer). Supabase Postgres stores state; Supabase Realtime (`postgres_changes`) pushes row changes to subscribed clients so `/dj`, `/play/[sessionCode]`, and `/display/[sessionCode]` stay in sync without polling. Pure domain logic (session transitions, leaderboard ranking, join-code generation) is isolated from Supabase I/O so it can be unit tested without a database.

**Tech Stack:** Next.js 15 (App Router, TypeScript), Supabase (Postgres, Realtime, Auth via `@supabase/ssr`), Vitest for unit tests, Supabase CLI for local Postgres + migrations.

**Spec:** `docs/superpowers/specs/2026-11-30-dj-trivia-app-design.md`

## Global Constraints

- Single game type: trivia (multiple choice). No other game templates in this plan.
- Guests are identified only by `table_id` — no guest accounts, no name entry.
- `/display/[sessionCode]` is read-only — it must never call a server action.
- One DJ account can own many events; every event has its own `join_code` used as the `[sessionCode]` route param for both `/play` and `/display`.
- No timers, no scoring curves, no anti-cheat — correctness is binary.
- Node 20+, npm as package manager, Supabase CLI (`supabase`) for local dev DB.

## Review Focus

- A second guest at the same table submits an answer after the first — the later submission must win, not error or duplicate a row. Covered in Task 7.
- The DJ clicks "next question" while already on the last question — session must move to `finished` status, not crash or wrap around. Covered in Task 5.
- A guest opens `/play/[sessionCode]` with a code that matches no event — page must show "session not found," not throw. Covered in Task 7.
- Two tables finish with the same correct-answer count — leaderboard must rank them deterministically (stable order), not flicker between renders. Covered in Task 8.
- The DJ reveals an answer before any table has submitted — tally and leaderboard must render as all-zero, not divide-by-zero or error. Covered in Task 8.

---

## File Structure

```
lib/supabase/env.ts            # env var validation (pure)
lib/supabase/browserClient.ts  # browser Supabase client
lib/supabase/serverClient.ts   # server/action Supabase client
lib/domain/joinCode.ts         # join code generation (pure)
lib/domain/session.ts          # session state transitions (pure)
lib/domain/leaderboard.ts      # leaderboard ranking (pure)
lib/db/events.ts                # event CRUD against Supabase
lib/db/tables.ts                # table CRUD against Supabase
lib/db/questions.ts             # question CRUD against Supabase
lib/db/sessions.ts              # session CRUD + state writes against Supabase
lib/db/answers.ts               # answer upsert/list against Supabase
supabase/migrations/0001_init.sql
app/dj/page.tsx                       # list/create events
app/dj/[eventId]/page.tsx             # manage tables & questions, start session
app/dj/[eventId]/session/page.tsx     # live control: advance/reveal, tally, leaderboard
app/play/[sessionCode]/page.tsx       # guest: table select -> answer
app/display/[sessionCode]/page.tsx    # read-only mirror
```

---

### Task 1: Project scaffold & Supabase env validation

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`
- Create: `lib/supabase/env.ts`
- Test: `lib/supabase/env.test.ts`

**Interfaces:**
- Produces: `getSupabaseEnv(): { url: string; anonKey: string }` — throws `Error` if `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is unset.

- [ ] **Step 1: Scaffold the Next.js project**

```bash
npx create-next-app@latest . --typescript --app --no-tailwind --eslint --src-dir=false --import-alias "@/*"
npm install @supabase/supabase-js @supabase/ssr
npm install -D vitest
```

- [ ] **Step 2: Add `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { environment: 'node' },
})
```

Add to `package.json` scripts: `"test": "vitest run"`.

- [ ] **Step 3: Write the failing test**

```ts
// lib/supabase/env.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { getSupabaseEnv } from './env'

describe('getSupabaseEnv', () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  })

  it('throws when url is missing', () => {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key'
    expect(() => getSupabaseEnv()).toThrow('NEXT_PUBLIC_SUPABASE_URL')
  })

  it('throws when anon key is missing', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    expect(() => getSupabaseEnv()).toThrow('NEXT_PUBLIC_SUPABASE_ANON_KEY')
  })

  it('returns both values when set', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key'
    expect(getSupabaseEnv()).toEqual({
      url: 'https://example.supabase.co',
      anonKey: 'anon-key',
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/supabase/env.test.ts`
Expected: FAIL with "Cannot find module './env'" or similar.

- [ ] **Step 4: Write minimal implementation**

```ts
// lib/supabase/env.ts
export function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL')

  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!anonKey) throw new Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY')

  return { url, anonKey }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run lib/supabase/env.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js project with Supabase env validation"
```

---

### Task 2: Database schema & migrations

**Files:**
- Create: `supabase/migrations/0001_init.sql`

**Interfaces:**
- Produces: tables `events`, `tables`, `questions`, `sessions`, `answers` matching the spec's data model, available to every later task's `lib/db/*.ts` queries.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0001_init.sql
create table events (
  id uuid primary key default gen_random_uuid(),
  dj_user_id uuid not null references auth.users(id),
  name text not null,
  join_code text not null unique,
  created_at timestamptz not null default now()
);

create table tables (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  label text not null
);

create table questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  "order" integer not null,
  text text not null,
  choices jsonb not null,
  correct_choice_index integer not null,
  unique (event_id, "order")
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'running', 'revealed', 'finished')),
  current_question_id uuid references questions(id),
  created_at timestamptz not null default now()
);

create table answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  question_id uuid not null references questions(id) on delete cascade,
  table_id uuid not null references tables(id) on delete cascade,
  choice_index integer not null,
  answered_at timestamptz not null default now(),
  unique (session_id, question_id, table_id)
);

alter table events enable row level security;
alter table tables enable row level security;
alter table questions enable row level security;
alter table sessions enable row level security;
alter table answers enable row level security;

create policy "dj manages own events" on events
  for all using (auth.uid() = dj_user_id);

create policy "public reads tables" on tables for select using (true);
create policy "dj manages own tables" on tables for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));

create policy "public reads questions" on questions for select using (true);
create policy "dj manages own questions" on questions for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));

create policy "public reads sessions" on sessions for select using (true);
create policy "dj manages own sessions" on sessions for all
  using (event_id in (select id from events where dj_user_id = auth.uid()));

create policy "public reads answers" on answers for select using (true);
create policy "public inserts answers" on answers for insert with check (true);
create policy "public updates own table answers" on answers for update using (true);
```

- [ ] **Step 2: Apply the migration locally**

Run: `supabase start && supabase db reset`
Expected: migration applies with no errors; output lists `Applying migration 0001_init.sql...`.

- [ ] **Step 3: Verify tables exist**

Run: `supabase db psql -c "\dt"`
Expected: output lists `events`, `tables`, `questions`, `sessions`, `answers`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0001_init.sql
git commit -m "feat: add initial database schema and RLS policies"
```

---

### Task 3: Join code generator + events data layer + DJ event creation

**Files:**
- Create: `lib/domain/joinCode.ts`
- Test: `lib/domain/joinCode.test.ts`
- Create: `lib/supabase/serverClient.ts`
- Create: `lib/db/events.ts`
- Create: `app/dj/page.tsx`
- Create: `app/dj/login/page.tsx`

**Interfaces:**
- Consumes: `getSupabaseEnv()` from Task 1.
- Produces: `generateJoinCode(rng?: () => number): string` (6-char uppercase alphanumeric, excludes `0/O/1/I`). `createEvent(name: string, djUserId: string): Promise<{ id: string; joinCode: string }>`. `listEventsForDj(djUserId: string): Promise<Array<{ id: string; name: string; joinCode: string }>>`.

- [ ] **Step 1: Write the failing test**

```ts
// lib/domain/joinCode.test.ts
import { describe, it, expect } from 'vitest'
import { generateJoinCode } from './joinCode'

describe('generateJoinCode', () => {
  it('returns a 6-character uppercase code', () => {
    const code = generateJoinCode(() => 0.5)
    expect(code).toHaveLength(6)
    expect(code).toMatch(/^[A-Z2-9]+$/)
  })

  it('excludes ambiguous characters 0 O 1 I', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateJoinCode(() => i / 50)
      expect(code).not.toMatch(/[0O1I]/)
    }
  })

  it('is deterministic for a given rng', () => {
    const rng = () => 0.1
    expect(generateJoinCode(rng)).toBe(generateJoinCode(rng))
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/domain/joinCode.test.ts`
Expected: FAIL with "Cannot find module './joinCode'".

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/domain/joinCode.ts
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I

export function generateJoinCode(rng: () => number = Math.random): string {
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += ALPHABET[Math.floor(rng() * ALPHABET.length) % ALPHABET.length]
  }
  return code
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/domain/joinCode.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Add the server Supabase client**

```ts
// lib/supabase/serverClient.ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getSupabaseEnv } from './env'

export async function createClient() {
  const cookieStore = await cookies()
  const { url, anonKey } = getSupabaseEnv()

  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
      },
    },
  })
}
```

- [ ] **Step 6: Add the events data layer**

```ts
// lib/db/events.ts
import { createClient } from '@/lib/supabase/serverClient'
import { generateJoinCode } from '@/lib/domain/joinCode'

export async function createEvent(name: string, djUserId: string) {
  const supabase = await createClient()
  const joinCode = generateJoinCode()

  const { data, error } = await supabase
    .from('events')
    .insert({ name, dj_user_id: djUserId, join_code: joinCode })
    .select('id, join_code')
    .single()

  if (error) throw error
  return { id: data.id, joinCode: data.join_code }
}

export async function listEventsForDj(djUserId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('id, name, join_code')
    .eq('dj_user_id', djUserId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data.map((e) => ({ id: e.id, name: e.name, joinCode: e.join_code }))
}
```

- [ ] **Step 7: Add the DJ dashboard page**

```tsx
// app/dj/page.tsx
import { createClient } from '@/lib/supabase/serverClient'
import { createEvent, listEventsForDj } from '@/lib/db/events'
import { redirect } from 'next/navigation'

async function createEventAction(formData: FormData) {
  'use server'
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const name = String(formData.get('name') ?? '')
  await createEvent(name, userData.user.id)
  redirect('/dj')
}

export default async function DjDashboard() {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) redirect('/dj/login')

  const events = await listEventsForDj(userData.user.id)

  return (
    <main>
      <h1>Your events</h1>
      <form action={createEventAction}>
        <input name="name" placeholder="Event name" required />
        <button type="submit">Create event</button>
      </form>
      <ul>
        {events.map((e) => (
          <li key={e.id}>
            <a href={`/dj/${e.id}`}>{e.name}</a> — code {e.joinCode}
          </li>
        ))}
      </ul>
    </main>
  )
}
```

- [ ] **Step 8: Add the DJ login page (magic link)**

```tsx
// app/dj/login/page.tsx
import { createClient } from '@/lib/supabase/serverClient'

async function sendMagicLinkAction(formData: FormData) {
  'use server'
  const supabase = await createClient()
  const email = String(formData.get('email') ?? '')
  const { error } = await supabase.auth.signInWithOtp({ email })
  if (error) throw error
}

export default function DjLogin() {
  return (
    <main>
      <h1>DJ login</h1>
      <form action={sendMagicLinkAction}>
        <input name="email" type="email" placeholder="you@example.com" required />
        <button type="submit">Send magic link</button>
      </form>
    </main>
  )
}
```

Run `npm run dev`, visit `/dj/login`, submit an email.
Expected: Supabase sends a magic-link email (check the local Supabase Inbucket at `http://localhost:54324` in local dev); clicking the link redirects back and `/dj` no longer redirects to `/dj/login`.

- [ ] **Step 9: Commit**

```bash
git add lib/domain/joinCode.ts lib/domain/joinCode.test.ts lib/supabase/serverClient.ts lib/db/events.ts app/dj/page.tsx app/dj/login/page.tsx
git commit -m "feat: add join code generator, events data layer, DJ dashboard and login"
```

---

### Task 4: Tables & questions data layer + DJ event detail page

**Files:**
- Create: `lib/db/tables.ts`
- Create: `lib/db/questions.ts`
- Create: `app/dj/[eventId]/page.tsx`

**Interfaces:**
- Consumes: `createClient()` from Task 3.
- Produces: `createTable(eventId: string, label: string): Promise<{ id: string }>`, `listTablesForEvent(eventId: string): Promise<Array<{ id: string; label: string }>>`, `createQuestion(eventId: string, order: number, text: string, choices: string[], correctChoiceIndex: number): Promise<{ id: string }>`, `listQuestionsForEvent(eventId: string): Promise<Array<{ id: string; order: number; text: string; choices: string[]; correctChoiceIndex: number }>>` — these are relied on by Task 5's session logic (needs ordered question list) and Task 7's guest page (needs table list).

- [ ] **Step 1: Add the tables data layer**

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
    .select('id, label')
    .eq('event_id', eventId)
    .order('label')

  if (error) throw error
  return data
}
```

- [ ] **Step 2: Add the questions data layer**

```ts
// lib/db/questions.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function createQuestion(
  eventId: string,
  order: number,
  text: string,
  choices: string[],
  correctChoiceIndex: number
) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .insert({ event_id: eventId, order, text, choices, correct_choice_index: correctChoiceIndex })
    .select('id')
    .single()

  if (error) throw error
  return { id: data.id }
}

export async function listQuestionsForEvent(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('questions')
    .select('id, order, text, choices, correct_choice_index')
    .eq('event_id', eventId)
    .order('order')

  if (error) throw error
  return data.map((q) => ({
    id: q.id,
    order: q.order,
    text: q.text,
    choices: q.choices as string[],
    correctChoiceIndex: q.correct_choice_index,
  }))
}
```

- [ ] **Step 3: Add the DJ event detail page**

```tsx
// app/dj/[eventId]/page.tsx
import { createTable, listTablesForEvent } from '@/lib/db/tables'
import { createQuestion, listQuestionsForEvent } from '@/lib/db/questions'
import { redirect } from 'next/navigation'

export default async function EventDetail({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const tables = await listTablesForEvent(eventId)
  const questions = await listQuestionsForEvent(eventId)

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
    await createQuestion(eventId, questions.length, text, choices, correctChoiceIndex)
    redirect(`/dj/${eventId}`)
  }

  return (
    <main>
      <h1>Tables</h1>
      <ul>{tables.map((t) => <li key={t.id}>{t.label}</li>)}</ul>
      <form action={addTableAction}>
        <input name="label" placeholder="Table label" required />
        <button type="submit">Add table</button>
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

- [ ] **Step 4: Commit**

```bash
git add lib/db/tables.ts lib/db/questions.ts "app/dj/[eventId]/page.tsx"
git commit -m "feat: add tables and questions data layer, DJ event detail page"
```

---

### Task 5: Session domain logic (pure state transitions)

**Files:**
- Create: `lib/domain/session.ts`
- Test: `lib/domain/session.test.ts`

**Interfaces:**
- Consumes: `Question` shape from Task 4 (`{ id: string; order: number }`).
- Produces: `nextQuestionId(questions: Array<{ id: string; order: number }>, currentQuestionId: string | null): string | null`, `advanceSession(questions, currentQuestionId): { status: 'running' | 'finished'; currentQuestionId: string | null }` — relied on by Task 6's session control page.

- [ ] **Step 1: Write the failing test**

```ts
// lib/domain/session.test.ts
import { describe, it, expect } from 'vitest'
import { nextQuestionId, advanceSession } from './session'

const questions = [
  { id: 'q1', order: 0 },
  { id: 'q2', order: 1 },
  { id: 'q3', order: 2 },
]

describe('nextQuestionId', () => {
  it('returns the first question when there is no current question', () => {
    expect(nextQuestionId(questions, null)).toBe('q1')
  })

  it('returns the next question in order', () => {
    expect(nextQuestionId(questions, 'q1')).toBe('q2')
  })

  it('returns null after the last question', () => {
    expect(nextQuestionId(questions, 'q3')).toBeNull()
  })
})

describe('advanceSession', () => {
  it('starts running at the first question when nothing is current', () => {
    expect(advanceSession(questions, null)).toEqual({ status: 'running', currentQuestionId: 'q1' })
  })

  it('moves to finished when advancing past the last question', () => {
    expect(advanceSession(questions, 'q3')).toEqual({ status: 'finished', currentQuestionId: null })
  })

  it('stays running for a middle question', () => {
    expect(advanceSession(questions, 'q1')).toEqual({ status: 'running', currentQuestionId: 'q2' })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/domain/session.test.ts`
Expected: FAIL with "Cannot find module './session'".

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/domain/session.ts
type QuestionRef = { id: string; order: number }

export function nextQuestionId(questions: QuestionRef[], currentQuestionId: string | null): string | null {
  const sorted = [...questions].sort((a, b) => a.order - b.order)
  if (currentQuestionId === null) return sorted[0]?.id ?? null

  const currentIndex = sorted.findIndex((q) => q.id === currentQuestionId)
  return sorted[currentIndex + 1]?.id ?? null
}

export function advanceSession(
  questions: QuestionRef[],
  currentQuestionId: string | null
): { status: 'running' | 'finished'; currentQuestionId: string | null } {
  const next = nextQuestionId(questions, currentQuestionId)
  return next === null ? { status: 'finished', currentQuestionId: null } : { status: 'running', currentQuestionId: next }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/domain/session.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/domain/session.ts lib/domain/session.test.ts
git commit -m "feat: add pure session state transition logic"
```

---

### Task 6: Sessions data layer + DJ session control page

**Files:**
- Create: `lib/db/sessions.ts`
- Create: `app/dj/[eventId]/session/page.tsx`
- Create: `app/dj/[eventId]/session/SessionControl.tsx`

**Interfaces:**
- Consumes: `advanceSession()` from Task 5, `listQuestionsForEvent()` from Task 4.
- Produces: `getOrCreateSession(eventId: string): Promise<{ id: string; status: string; currentQuestionId: string | null }>`, `advanceSessionInDb(sessionId: string, eventId: string): Promise<void>`, `revealCurrentAnswer(sessionId: string): Promise<void>` — relied on by Task 7 (guest page reads session status) and Task 9 (display page reads session status).

- [ ] **Step 1: Add the sessions data layer**

```ts
// lib/db/sessions.ts
import { createClient } from '@/lib/supabase/serverClient'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { advanceSession } from '@/lib/domain/session'

export async function getOrCreateSession(eventId: string) {
  const supabase = await createClient()
  const { data: existing, error: fetchError } = await supabase
    .from('sessions')
    .select('id, status, current_question_id')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (fetchError) throw fetchError
  if (existing) return { id: existing.id, status: existing.status, currentQuestionId: existing.current_question_id }

  const { data: created, error: createError } = await supabase
    .from('sessions')
    .insert({ event_id: eventId, status: 'pending' })
    .select('id, status, current_question_id')
    .single()

  if (createError) throw createError
  return { id: created.id, status: created.status, currentQuestionId: created.current_question_id }
}

export async function advanceSessionInDb(sessionId: string, eventId: string) {
  const supabase = await createClient()
  const questions = await listQuestionsForEvent(eventId)

  const { data: session, error: fetchError } = await supabase
    .from('sessions')
    .select('current_question_id')
    .eq('id', sessionId)
    .single()
  if (fetchError) throw fetchError

  const next = advanceSession(questions, session.current_question_id)

  const { error: updateError } = await supabase
    .from('sessions')
    .update({ status: next.status, current_question_id: next.currentQuestionId })
    .eq('id', sessionId)
  if (updateError) throw updateError
}

export async function revealCurrentAnswer(sessionId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('sessions').update({ status: 'revealed' }).eq('id', sessionId)
  if (error) throw error
}
```

- [ ] **Step 2: Add the session control page (server component + client realtime control)**

```tsx
// app/dj/[eventId]/session/page.tsx
import { getOrCreateSession } from '@/lib/db/sessions'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import SessionControl from './SessionControl'

export default async function SessionPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const session = await getOrCreateSession(eventId)
  const questions = await listQuestionsForEvent(eventId)
  const tables = await listTablesForEvent(eventId)

  return (
    <SessionControl
      eventId={eventId}
      sessionId={session.id}
      initialStatus={session.status}
      initialCurrentQuestionId={session.currentQuestionId}
      questions={questions}
      tables={tables}
    />
  )
}
```

```tsx
// app/dj/[eventId]/session/SessionControl.tsx
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'

type Question = { id: string; order: number; text: string; choices: string[]; correctChoiceIndex: number }
type Table = { id: string; label: string }

export default function SessionControl({
  eventId,
  sessionId,
  initialStatus,
  initialCurrentQuestionId,
  questions,
  tables,
}: {
  eventId: string
  sessionId: string
  initialStatus: string
  initialCurrentQuestionId: string | null
  questions: Question[]
  tables: Table[]
}) {
  const [status, setStatus] = useState(initialStatus)
  const [currentQuestionId, setCurrentQuestionId] = useState(initialCurrentQuestionId)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`session-${sessionId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, (payload) => {
        setStatus(payload.new.status)
        setCurrentQuestionId(payload.new.current_question_id)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)

  async function next() {
    await fetch(`/api/sessions/${sessionId}/advance`, { method: 'POST', body: JSON.stringify({ eventId }) })
  }

  async function reveal() {
    await fetch(`/api/sessions/${sessionId}/reveal`, { method: 'POST' })
  }

  return (
    <main>
      <h1>Session: {status}</h1>
      {currentQuestion && <p>Current question: {currentQuestion.text}</p>}
      <button onClick={next}>Next question</button>
      <button onClick={reveal} disabled={!currentQuestion}>Reveal</button>
      <p>Tables: {tables.map((t) => t.label).join(', ')}</p>
    </main>
  )
}
```

- [ ] **Step 3: Add the API routes the control buttons call**

```ts
// app/api/sessions/[sessionId]/advance/route.ts
import { advanceSessionInDb } from '@/lib/db/sessions'

export async function POST(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const { eventId } = await request.json()
  await advanceSessionInDb(sessionId, eventId)
  return Response.json({ ok: true })
}
```

```ts
// app/api/sessions/[sessionId]/reveal/route.ts
import { revealCurrentAnswer } from '@/lib/db/sessions'

export async function POST(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  await revealCurrentAnswer(sessionId)
  return Response.json({ ok: true })
}
```

- [ ] **Step 4: Add the browser Supabase client used by `SessionControl`**

```ts
// lib/supabase/browserClient.ts
import { createBrowserClient } from '@supabase/ssr'
import { getSupabaseEnv } from './env'

export function createClient() {
  const { url, anonKey } = getSupabaseEnv()
  return createBrowserClient(url, anonKey)
}
```

- [ ] **Step 5: Manually verify**

Run `npm run dev`, create an event, add 2 questions and 2 tables through `/dj`, open `/dj/<eventId>/session`, click "Next question" and confirm the page updates via the realtime subscription (check browser devtools Network/WS tab for the Supabase realtime connection).
Expected: status moves `pending` → `running`, current question text appears, second click shows question 2, third click moves to `finished`.

- [ ] **Step 6: Commit**

```bash
git add lib/db/sessions.ts lib/supabase/browserClient.ts "app/dj/[eventId]/session" "app/api/sessions"
git commit -m "feat: add sessions data layer and DJ live session control"
```

---

### Task 7: Answers data layer + guest play page

**Files:**
- Create: `lib/db/answers.ts`
- Create: `lib/client/participantIdentity.ts`
- Create: `app/play/[sessionCode]/page.tsx`
- Create: `app/play/[sessionCode]/PlayClient.tsx`
- Create: `app/api/answers/route.ts`
- Create: `lib/db/eventsByJoinCode.ts`

**Interfaces:**
- Consumes: `createClient()` from Task 3, `listTablesForEvent()` from Task 4, `getOrCreateSession()` from Task 6.
- Produces: `upsertAnswer(sessionId: string, questionId: string, tableId: string, choiceIndex: number): Promise<void>`, `getEventByJoinCode(joinCode: string): Promise<{ id: string } | null>` — relied on by Task 9 (display page resolves the same join code). `getStoredIdentity(): ParticipantIdentity | null`, `storeIdentity(identity: ParticipantIdentity): void`, `clearIdentity(): void`, where `type ParticipantIdentity = { tableId: string }` — isolates how a guest's identity persists across page loads from `PlayClient`'s render logic, so a future `guestId` field (event-scoped guest naming/matching, see follow-up plan) can be added to this one module and its type without touching gameplay rendering.

- [ ] **Step 1: Write the failing test for the upsert conflict target**

Upsert correctness (last write per table wins) is enforced by the `unique (session_id, question_id, table_id)` constraint from Task 2 plus `onConflict` below — this is DB behavior, not pure logic, so it's verified by manual/integration check in Step 5, matching the spec's call to verify realtime behavior manually rather than with a full e2e harness.

- [ ] **Step 2: Add the answers data layer**

```ts
// lib/db/answers.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function upsertAnswer(sessionId: string, questionId: string, tableId: string, choiceIndex: number) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('answers')
    .upsert(
      { session_id: sessionId, question_id: questionId, table_id: tableId, choice_index: choiceIndex },
      { onConflict: 'session_id,question_id,table_id' }
    )
  if (error) throw error
}
```

- [ ] **Step 3: Add the join-code lookup**

```ts
// lib/db/eventsByJoinCode.ts
import { createClient } from '@/lib/supabase/serverClient'

export async function getEventByJoinCode(joinCode: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('id')
    .eq('join_code', joinCode)
    .maybeSingle()

  if (error) throw error
  return data
}
```

- [ ] **Step 4: Add the participant identity module**

This is the seam for the future event-scoped guest model (guest names themselves, gets matched against the event's guest list, then finds their table). Keeping it as a standalone pure-ish module now — rather than inline `localStorage` calls in `PlayClient` — means that work later only touches this file and its type, not the gameplay rendering below.

```ts
// lib/client/participantIdentity.ts
const STORAGE_KEY = 'participantIdentity'

export type ParticipantIdentity = {
  tableId: string
  // guestId?: string — added when event-scoped guest naming/matching lands
}

export function getStoredIdentity(): ParticipantIdentity | null {
  if (typeof window === 'undefined') return null
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as ParticipantIdentity
  } catch {
    return null
  }
}

export function storeIdentity(identity: ParticipantIdentity): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(identity))
}

export function clearIdentity(): void {
  window.localStorage.removeItem(STORAGE_KEY)
}
```

- [ ] **Step 5: Add the guest play page and its client component**

```tsx
// app/play/[sessionCode]/page.tsx
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { getOrCreateSession } from '@/lib/db/sessions'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import PlayClient from './PlayClient'

export default async function PlayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found. Check the code and try again.</p></main>
  }

  const session = await getOrCreateSession(event.id)
  const questions = await listQuestionsForEvent(event.id)
  const tables = await listTablesForEvent(event.id)

  return (
    <PlayClient
      sessionId={session.id}
      initialStatus={session.status}
      initialCurrentQuestionId={session.currentQuestionId}
      questions={questions}
      tables={tables}
    />
  )
}
```

```tsx
// app/play/[sessionCode]/PlayClient.tsx
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { getStoredIdentity, storeIdentity } from '@/lib/client/participantIdentity'

type Question = { id: string; text: string; choices: string[] }
type Table = { id: string; label: string }

export default function PlayClient({
  sessionId,
  initialStatus,
  initialCurrentQuestionId,
  questions,
  tables,
}: {
  sessionId: string
  initialStatus: string
  initialCurrentQuestionId: string | null
  questions: Question[]
  tables: Table[]
}) {
  const [tableId, setTableId] = useState<string | null>(() => getStoredIdentity()?.tableId ?? null)
  const [status, setStatus] = useState(initialStatus)
  const [currentQuestionId, setCurrentQuestionId] = useState(initialCurrentQuestionId)
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`session-${sessionId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, (payload) => {
        setStatus(payload.new.status)
        setCurrentQuestionId(payload.new.current_question_id)
        setSelectedChoice(null)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  function joinTable(id: string) {
    storeIdentity({ tableId: id })
    setTableId(id)
  }

  async function submitAnswer(choiceIndex: number) {
    if (!tableId || !currentQuestionId) return
    setSelectedChoice(choiceIndex)
    await fetch('/api/answers', {
      method: 'POST',
      body: JSON.stringify({ sessionId, questionId: currentQuestionId, tableId, choiceIndex }),
    })
  }

  if (!tableId) {
    return (
      <main>
        <h1>Pick your table</h1>
        <ul>
          {tables.map((t) => (
            <li key={t.id}><button onClick={() => joinTable(t.id)}>{t.label}</button></li>
          ))}
        </ul>
      </main>
    )
  }

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)

  if (status === 'pending' || !currentQuestion) return <main><p>Waiting for the DJ to start...</p></main>
  if (status === 'finished') return <main><p>Trivia is over. Thanks for playing!</p></main>

  return (
    <main>
      <h1>{currentQuestion.text}</h1>
      {currentQuestion.choices.map((choice, index) => (
        <button key={index} onClick={() => submitAnswer(index)} disabled={selectedChoice !== null}>
          {choice}
        </button>
      ))}
      {selectedChoice !== null && <p>Answer submitted!</p>}
    </main>
  )
}
```

- [ ] **Step 6: Add the API route and manually verify the upsert**

```ts
// app/api/answers/route.ts
import { upsertAnswer } from '@/lib/db/answers'

export async function POST(request: Request) {
  const { sessionId, questionId, tableId, choiceIndex } = await request.json()
  await upsertAnswer(sessionId, questionId, tableId, choiceIndex)
  return Response.json({ ok: true })
}
```

Run `npm run dev`, open `/play/<joinCode>` in two browser tabs, pick the **same table** in both, submit different answers from each tab for the same question.
Expected: `select * from answers` shows exactly one row for that `(session_id, question_id, table_id)` with the choice from whichever tab submitted last — confirms the Review Focus scenario "second guest at same table answers after the first."

- [ ] **Step 7: Commit**

```bash
git add lib/db/answers.ts lib/db/eventsByJoinCode.ts lib/client/participantIdentity.ts "app/play/[sessionCode]" app/api/answers
git commit -m "feat: add answers data layer, participant identity module, and guest play page"
```

---

### Task 8: Leaderboard domain logic + wiring into DJ session page

**Files:**
- Create: `lib/domain/leaderboard.ts`
- Test: `lib/domain/leaderboard.test.ts`
- Modify: `app/dj/[eventId]/session/SessionControl.tsx` (add live tally + leaderboard)
- Modify: `lib/db/answers.ts` (add `listAnswersForSession`)

**Interfaces:**
- Consumes: `Table` and `Question` shapes from Task 4, answer rows `{ tableId: string; questionId: string; choiceIndex: number }`.
- Produces: `computeLeaderboard(tables: Table[], questions: Question[], answers: Answer[]): Array<{ tableId: string; label: string; correctCount: number; rank: number }>` — relied on by Task 9's display page.

- [ ] **Step 1: Write the failing test**

```ts
// lib/domain/leaderboard.test.ts
import { describe, it, expect } from 'vitest'
import { computeLeaderboard } from './leaderboard'

const tables = [{ id: 't1', label: 'Table 1' }, { id: 't2', label: 'Table 2' }, { id: 't3', label: 'Table 3' }]
const questions = [
  { id: 'q1', correctChoiceIndex: 0 },
  { id: 'q2', correctChoiceIndex: 1 },
]

describe('computeLeaderboard', () => {
  it('ranks tables by correct answer count, descending', () => {
    const answers = [
      { tableId: 't1', questionId: 'q1', choiceIndex: 0 },
      { tableId: 't1', questionId: 'q2', choiceIndex: 1 },
      { tableId: 't2', questionId: 'q1', choiceIndex: 0 },
    ]
    const result = computeLeaderboard(tables, questions, answers)
    expect(result[0]).toEqual({ tableId: 't1', label: 'Table 1', correctCount: 2, rank: 1 })
    expect(result[1]).toEqual({ tableId: 't2', label: 'Table 2', correctCount: 1, rank: 2 })
  })

  it('gives tied tables the same rank, ordered by label as a stable tiebreak', () => {
    const answers = [
      { tableId: 't2', questionId: 'q1', choiceIndex: 0 },
      { tableId: 't1', questionId: 'q1', choiceIndex: 0 },
    ]
    const result = computeLeaderboard(tables, questions, answers)
    expect(result[0]).toEqual({ tableId: 't1', label: 'Table 1', correctCount: 1, rank: 1 })
    expect(result[1]).toEqual({ tableId: 't2', label: 'Table 2', correctCount: 1, rank: 1 })
    expect(result[2]).toEqual({ tableId: 't3', label: 'Table 3', correctCount: 0, rank: 3 })
  })

  it('returns every table at rank 1 with zero correct when there are no answers yet', () => {
    const result = computeLeaderboard(tables, questions, [])
    expect(result.every((r) => r.correctCount === 0 && r.rank === 1)).toBe(true)
    expect(result).toHaveLength(3)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/domain/leaderboard.test.ts`
Expected: FAIL with "Cannot find module './leaderboard'".

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/domain/leaderboard.ts
type Table = { id: string; label: string }
type Question = { id: string; correctChoiceIndex: number }
type Answer = { tableId: string; questionId: string; choiceIndex: number }

export function computeLeaderboard(tables: Table[], questions: Question[], answers: Answer[]) {
  const correctByQuestion = new Map(questions.map((q) => [q.id, q.correctChoiceIndex]))

  const scores = tables.map((table) => {
    const correctCount = answers.filter(
      (a) => a.tableId === table.id && a.choiceIndex === correctByQuestion.get(a.questionId)
    ).length
    return { tableId: table.id, label: table.label, correctCount }
  })

  const sorted = [...scores].sort((a, b) => b.correctCount - a.correctCount || a.label.localeCompare(b.label))

  let rank = 0
  let previousScore: number | null = null
  return sorted.map((entry, index) => {
    if (entry.correctCount !== previousScore) {
      rank = index + 1
      previousScore = entry.correctCount
    }
    return { ...entry, rank }
  })
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/domain/leaderboard.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Add `listAnswersForSession` and wire the leaderboard into `SessionControl`**

```ts
// lib/db/answers.ts (append)
export async function listAnswersForSession(sessionId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('answers')
    .select('table_id, question_id, choice_index')
    .eq('session_id', sessionId)

  if (error) throw error
  return data.map((a) => ({ tableId: a.table_id, questionId: a.question_id, choiceIndex: a.choice_index }))
}
```

Add to `SessionControl.tsx`: subscribe to `postgres_changes` on `answers` filtered by `session_id=eq.${sessionId}`, refetch answers via a new `/api/sessions/[sessionId]/answers` GET route on each change, pass through `computeLeaderboard(tables, questions, answers)`, and render the ranked list below the existing controls.

- [ ] **Step 6: Commit**

```bash
git add lib/domain/leaderboard.ts lib/domain/leaderboard.test.ts lib/db/answers.ts "app/dj/[eventId]/session/SessionControl.tsx"
git commit -m "feat: add leaderboard ranking and wire live tally into DJ session control"
```

---

### Task 9: Display route (read-only mirror)

**Files:**
- Create: `app/display/[sessionCode]/page.tsx`
- Create: `app/display/[sessionCode]/DisplayClient.tsx`

**Interfaces:**
- Consumes: `getEventByJoinCode()` from Task 7, `getOrCreateSession()` from Task 6, `listQuestionsForEvent()`/`listTablesForEvent()` from Task 4, `computeLeaderboard()` from Task 8.
- Produces: nothing consumed by later tasks — this is the final route for v1.

- [ ] **Step 1: Add the display page and client component**

```tsx
// app/display/[sessionCode]/page.tsx
import { getEventByJoinCode } from '@/lib/db/eventsByJoinCode'
import { getOrCreateSession } from '@/lib/db/sessions'
import { listQuestionsForEvent } from '@/lib/db/questions'
import { listTablesForEvent } from '@/lib/db/tables'
import DisplayClient from './DisplayClient'

export default async function DisplayPage({ params }: { params: Promise<{ sessionCode: string }> }) {
  const { sessionCode } = await params
  const event = await getEventByJoinCode(sessionCode)

  if (!event) {
    return <main><p>Session not found.</p></main>
  }

  const session = await getOrCreateSession(event.id)
  const questions = await listQuestionsForEvent(event.id)
  const tables = await listTablesForEvent(event.id)

  return (
    <DisplayClient
      sessionId={session.id}
      initialStatus={session.status}
      initialCurrentQuestionId={session.currentQuestionId}
      questions={questions}
      tables={tables}
    />
  )
}
```

```tsx
// app/display/[sessionCode]/DisplayClient.tsx
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browserClient'
import { computeLeaderboard } from '@/lib/domain/leaderboard'

type Question = { id: string; text: string; correctChoiceIndex: number }
type Table = { id: string; label: string }
type Answer = { tableId: string; questionId: string; choiceIndex: number }

export default function DisplayClient({
  sessionId,
  initialStatus,
  initialCurrentQuestionId,
  questions,
  tables,
}: {
  sessionId: string
  initialStatus: string
  initialCurrentQuestionId: string | null
  questions: Question[]
  tables: Table[]
}) {
  const [status, setStatus] = useState(initialStatus)
  const [currentQuestionId, setCurrentQuestionId] = useState(initialCurrentQuestionId)
  const [answers, setAnswers] = useState<Answer[]>([])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`display-${sessionId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, (payload) => {
        setStatus(payload.new.status)
        setCurrentQuestionId(payload.new.current_question_id)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answers', filter: `session_id=eq.${sessionId}` }, (payload) => {
        const row = payload.new as { table_id: string; question_id: string; choice_index: number }
        setAnswers((prev) => [
          ...prev.filter((a) => !(a.tableId === row.table_id && a.questionId === row.question_id)),
          { tableId: row.table_id, questionId: row.question_id, choiceIndex: row.choice_index },
        ])
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId])

  const currentQuestion = questions.find((q) => q.id === currentQuestionId)
  const tally = tables.map((t) => ({
    label: t.label,
    hasAnswered: answers.some((a) => a.tableId === t.id && a.questionId === currentQuestionId),
  }))
  const leaderboard = computeLeaderboard(tables, questions, answers)

  return (
    <main>
      {status === 'pending' && <p>Get ready...</p>}
      {currentQuestion && status !== 'finished' && (
        <>
          <h1>{currentQuestion.text}</h1>
          <p>{tally.filter((t) => t.hasAnswered).length} / {tally.length} tables have answered</p>
          {status === 'revealed' && <p>Correct answer: option {currentQuestion.correctChoiceIndex + 1}</p>}
        </>
      )}
      <h2>Leaderboard</h2>
      <ol>
        {leaderboard.map((row) => (
          <li key={row.tableId}>#{row.rank} {row.label} — {row.correctCount}</li>
        ))}
      </ol>
    </main>
  )
}
```

- [ ] **Step 2: Manually verify the three-way sync**

Run `npm run dev`. Open `/dj/<eventId>/session`, `/play/<joinCode>` (pick a table), and `/display/<joinCode>` in three separate browser windows side by side.
Expected: clicking "Next question" on the DJ view updates both other views within ~1 second; submitting an answer on the play view increments the tally on both the DJ and display views; clicking "Reveal" shows the correct answer on play and display and updates the leaderboard rank on both.

- [ ] **Step 3: Commit**

```bash
git add "app/display/[sessionCode]"
git commit -m "feat: add read-only display route mirroring live session state"
```

---

### Task 10: End-to-end manual verification pass

**Files:** none (verification only, no code changes)

- [ ] **Step 1: Run through the full Review Focus list against a real local Supabase instance**

With `supabase start` and `npm run dev` running, manually confirm each of the five Review Focus scenarios holds against the live app, not just unit tests:
1. Two tabs, same table, different answers on the same question → only the later answer persists.
2. DJ clicks "Next question" repeatedly past the last question → session reaches `finished`, no error in server logs.
3. Visit `/play/BADCODE` → "Session not found" renders, no 500.
4. Create two tables with identical scores → leaderboard shows both at the same rank number.
5. Click "Reveal" before any table answers the current question → tally shows `0 / N`, leaderboard shows all zeros, no error.

- [ ] **Step 2: Record results**

If any scenario fails, file it as a fix task before considering v1 done — do not relax the Review Focus list to match broken behavior.
