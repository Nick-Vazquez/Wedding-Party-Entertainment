# UI Design System Adoption Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Install Tailwind + shadcn/ui and restyle every existing page onto three shared primitives (TablePicker, RequestRow/RequestList, Leaderboard/AnswerTally/ChoiceButtons) without changing any component's data flow, props, or realtime/state-machine behavior.

**Architecture:** Add shadcn/ui on top of Tailwind v4 (CSS-first config, no `tailwind.config.ts`). Build the three cross-page primitives first as top-level `components/`, then migrate each existing page in place — same file, same props, same state machine, only the returned JSX changes. Guest-facing pages first, then TV displays, then the DJ dashboard, then `/find` and the landing page.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind v4, shadcn/ui (Radix primitives), TypeScript, npm.

**Spec:** `docs/superpowers/specs/2026-12-01-ui-design-system-adoption-design.md`

## Global Constraints

- Next.js 16 / React 19 — no framework or routing change.
- Tailwind + shadcn/ui only; no DaisyUI, no other component library.
- No new automated tests (spec non-goal) — each task's verification is a
  manual click-through of the page's existing states, run via `npm run dev`.
- Do not change any component's props, exported function signatures, state
  machine branches, or Supabase realtime subscription logic — only the JSX
  returned by each component may change.
- Shared primitives (`TablePicker`, `RequestRow`, `RequestList`, `RowAlert`,
  `Leaderboard`, `AnswerTally`, `ChoiceButtons`) live in top-level
  `components/`; shadcn-generated primitives live in `components/ui/`.
  Everything else stays colocated under its existing `app/<route>/` folder.
- `RequestRow`, `Leaderboard`, `AnswerTally`, `ChoiceButtons` take a
  `size?: 'default' | 'display'` prop from the moment they're created —
  `'display'` is for the no-touch, viewed-from-a-distance TV surfaces
  (`/display`, `/requests/[sessionCode]/display`); `'default'` is for the
  touch-driven mobile guest and DJ surfaces.
- Keep `app/globals.css`'s Tailwind layer; drop the old
  `--background`/`--foreground` vars in favor of shadcn's generated theme
  tokens. One theme only — no light/dark toggle.

## Review Focus

- `RowAlert` must render all three existing error variants
  (`NO_ACTIVE_DEVICE`, `RECONNECT_SPOTIFY`, `ERROR`) with the same copy and
  the same `/dj/spotify/connect` link as today — a missed variant silently
  drops the DJ's reconnect path. Covered in Task 3.
- Empty-state copy must survive migration verbatim: "No requests yet — be
  the first." and "No match, try again." must still appear exactly when
  their lists are empty. Covered in Tasks 3, 6, 8.
- Disabled/already-acted states (`selectedChoice !== null`, `alreadyVoted`,
  `status === 'finished'`) must stay wired to the real `disabled` attribute
  on the underlying `<button>`, not merely styled to look disabled, or
  double-submission becomes possible. Covered in Tasks 4, 5, 7.
- `size="display"` must visibly differ from `size="default"` (type scale,
  contrast) — a no-op prop defeats the reason it exists. Covered in Task 4,
  verified again in Task 6.
- The table-picker's localStorage round-trip (`joinTable`/`changeTable`)
  must keep working after restyling — `TablePicker` only ever receives
  `tables` and `onPick`; each page keeps its own `joinTable`/`changeTable`
  wiring untouched. Covered in Task 2, verified again in Task 5.

---

### Task 1: Install Tailwind + shadcn/ui

**Files:**
- Create: `components.json`, `lib/utils.ts`
- Modify: `app/globals.css`, `package.json`

**Interfaces:**
- Produces: the `cn(...)` helper in `lib/utils.ts` (shadcn's standard
  `clsx` + `tailwind-merge` wrapper) that every later task's components
  import for conditional classnames.

- [ ] **Step 1: Install Tailwind and shadcn's CLI dependencies**

Run: `npx shadcn@latest init -d`
Expected: creates/updates `components.json`, `app/globals.css` (adds
`@import "tailwindcss";` and a shadcn `@theme`/CSS-vars block), `lib/utils.ts`,
and adds `tailwindcss`, `tailwind-merge`, `clsx`, `class-variance-authority`,
`lucide-react` to `package.json`.

- [ ] **Step 2: Remove the superseded theme vars**

In `app/globals.css`, delete the old `:root { --background; --foreground }`
block and the `@media (prefers-color-scheme: dark)` block that reference
them (both now superseded by shadcn's generated tokens). Keep the
`html, body` sizing rules and the `* { box-sizing, padding, margin }` reset
— those aren't part of the old theme.

- [ ] **Step 3: Manual verification**

Run `npm run dev`, load `/`. Expected: page renders with no console errors
about missing CSS vars, Tailwind utility classes take effect if you add one
ad hoc (e.g. temporarily add `className="text-red-500"` to a heading, see it
render red, then remove it).

- [ ] **Step 4: Add the shadcn components this plan needs**

Run: `npx shadcn@latest add button card alert badge table input form label`
Expected: creates `components/ui/{button,card,alert,badge,table,input,form,label}.tsx`.

- [ ] **Step 5: Commit**

```bash
git add components.json lib/utils.ts app/globals.css package.json package-lock.json components/ui
git commit -m "chore: install Tailwind and shadcn/ui"
```

---

### Task 2: TablePicker primitive

**Files:**
- Create: `components/TablePicker.tsx`

**Interfaces:**
- Consumes: `components/ui/card.tsx`, `components/ui/button.tsx` (Task 1).
- Produces: `TablePicker({ tables, onPick }: { tables: { id: string; label: string }[]; onPick: (id: string) => void }): JSX.Element` — later tasks (5) import this and pass their existing `tables` prop and `joinTable` function straight through as `onPick`.

- [ ] **Step 1: Implement `TablePicker` in `components/TablePicker.tsx`**

```tsx
export function TablePicker({
  tables,
  onPick,
}: {
  tables: { id: string; label: string }[]
  onPick: (id: string) => void
}) {
  // render a Card per table with a full-width Button calling onPick(table.id)
}
```

Use shadcn `Card` + `Button` in a responsive grid (e.g. `grid grid-cols-2
gap-3 sm:grid-cols-3`). No other props, no internal state — it's a pure
render of `tables` with one callback, matching today's `<ul><li><button>`
structure exactly in behavior.

- [ ] **Step 2: Manual verification**

Temporarily render `<TablePicker tables={[{id:'1',label:'Table 1'},{id:'2',label:'Table 2'}]} onPick={(id) => console.log(id)} />` in a scratch page or via the dev server's React DevTools; confirm clicking a card logs the right id. Remove the scratch usage before committing.

- [ ] **Step 3: Commit**

```bash
git add components/TablePicker.tsx
git commit -m "feat: add TablePicker primitive"
```

---

### Task 3: RequestRow, RequestList, RowAlert primitives

**Files:**
- Create: `components/RequestRow.tsx`, `components/RequestList.tsx`, `components/RowAlert.tsx`

**Interfaces:**
- Consumes: `components/ui/{card,badge,alert}.tsx` (Task 1).
- Produces:
  - `type RankedRequest = { id: string; spotifyTrackId: string; title: string; artist: string; albumArtUrl: string | null; requestedAt: string; voteCount: number; rank: number }` (exported from `RequestRow.tsx`, matches the shape already used by `QueueControl`, `RequestsPlayClient`, both `DisplayClient`s).
  - `RowAlert({ kind }: { kind: 'NO_ACTIVE_DEVICE' | 'RECONNECT_SPOTIFY' | 'ERROR' }): JSX.Element` — renders the exact copy/links from today's inline conditionals (`"Start playback on a device first"`, a `/dj/spotify/connect` link + `"Reconnect Spotify"`, `"Could not update this request. Try again."`).
  - `RequestRow({ request, size, alert, actions }: { request: RankedRequest; size?: 'default' | 'display'; alert?: 'NO_ACTIVE_DEVICE' | 'RECONNECT_SPOTIFY' | 'ERROR' | null; actions?: React.ReactNode }): JSX.Element` — renders rank badge, title, artist, vote count, optional album art, the `actions` node (caller-supplied buttons), and `<RowAlert kind={alert} />` when `alert` is set.
  - `RequestList({ requests, size, emptyMessage, renderActions, rowAlerts }: { requests: RankedRequest[]; size?: 'default' | 'display'; emptyMessage?: string; renderActions?: (request: RankedRequest) => React.ReactNode; rowAlerts?: Record<string, string> }): JSX.Element` — maps `RequestRow`s, or renders `emptyMessage` when `requests.length === 0`. Later tasks (5, 7) import `RequestList` and pass their existing `requests` state, their existing per-row action buttons as `renderActions`, and (for Task 7) their existing `rowErrors` as `rowAlerts`.

- [ ] **Step 1: Implement `RowAlert` in `components/RowAlert.tsx`**

Use shadcn `Alert` with `role="alert"` (already implicit in shadcn's Alert).
Three branches, copy taken verbatim from `QueueControl.tsx:177-183` and
`app/dj/page.tsx:35-37`'s Spotify-reconnect link.

- [ ] **Step 2: Implement `RequestRow` in `components/RequestRow.tsx`**

```tsx
export type RankedRequest = { /* as above */ }

export function RequestRow({
  request,
  size = 'default',
  alert,
  actions,
}: {
  request: RankedRequest
  size?: 'default' | 'display'
  alert?: 'NO_ACTIVE_DEVICE' | 'RECONNECT_SPOTIFY' | 'ERROR' | null
  actions?: React.ReactNode
}) {
  // rank Badge, optional albumArtUrl <img>, title — artist, (voteCount votes),
  // actions on the right, RowAlert below when alert is set.
  // size === 'display' scales type up and drops any hover-only affordance.
}
```

- [ ] **Step 3: Implement `RequestList` in `components/RequestList.tsx`**

```tsx
export function RequestList({
  requests,
  size = 'default',
  emptyMessage,
  renderActions,
  rowAlerts,
}: {
  requests: RankedRequest[]
  size?: 'default' | 'display'
  emptyMessage?: string
  renderActions?: (request: RankedRequest) => React.ReactNode
  rowAlerts?: Record<string, string>
}) {
  // requests.length === 0 && emptyMessage -> render it; else map RequestRow
}
```

- [ ] **Step 4: Manual verification**

Scratch-render `RequestList` with 0 requests and `emptyMessage="No requests yet — be the first."` — confirm the message shows. Scratch-render with 2 requests, one with `rowAlerts={{ [id]: 'RECONNECT_SPOTIFY' }}` — confirm the alert and its link render. Remove scratch usage before committing.

- [ ] **Step 5: Commit**

```bash
git add components/RequestRow.tsx components/RequestList.tsx components/RowAlert.tsx
git commit -m "feat: add RequestRow, RequestList, RowAlert primitives"
```

---

### Task 4: Leaderboard, AnswerTally, ChoiceButtons primitives

**Files:**
- Create: `components/Leaderboard.tsx`, `components/AnswerTally.tsx`, `components/ChoiceButtons.tsx`

**Interfaces:**
- Consumes: `components/ui/{table,badge,button}.tsx` (Task 1).
- Produces:
  - `Leaderboard({ rows, size }: { rows: { tableId: string; rank: number; label: string; correctCount: number }[]; size?: 'default' | 'display' }): JSX.Element` — matches `computeLeaderboard`'s return shape (`lib/domain/leaderboard.ts`) exactly, so callers pass its result straight through.
  - `AnswerTally({ tally, size }: { tally: { label: string; hasAnswered: boolean }[]; size?: 'default' | 'display' }): JSX.Element` — renders the "`X / Y` tables have answered" line plus the per-table list, matching `SessionControl.tsx:103-109` and `DisplayClient.tsx:140`.
  - `ChoiceButtons({ choices, selectedIndex, revealedIndex, disabled, onSelect, size }: { choices: string[]; selectedIndex: number | null; revealedIndex?: number; disabled?: boolean; onSelect: (index: number) => void; size?: 'default' | 'display' }): JSX.Element` — renders one `Button` per choice; disabled when `disabled` is true; later task (5) passes `PlayClient`'s existing `selectedChoice`, `revealedChoiceIndex`, and `submitAnswer` straight through.

- [ ] **Step 1: Implement `Leaderboard` in `components/Leaderboard.tsx`**

Use shadcn `Table` (or an ordered list of styled rows if `Table` reads
awkwardly for a 2-5 row leaderboard — builder's call) with a `Badge` for
`#rank`. `size === 'display'` scales type/row height up for TV legibility.

- [ ] **Step 2: Implement `AnswerTally` in `components/AnswerTally.tsx`**

Renders the "`{answered} / {total} tables have answered`" summary line and
a list of `{label}: answered | not yet` rows, same copy as today.

- [ ] **Step 3: Implement `ChoiceButtons` in `components/ChoiceButtons.tsx`**

```tsx
export function ChoiceButtons({
  choices,
  selectedIndex,
  revealedIndex,
  disabled,
  onSelect,
  size = 'default',
}: {
  choices: string[]
  selectedIndex: number | null
  revealedIndex?: number
  disabled?: boolean
  onSelect: (index: number) => void
  size?: 'default' | 'display'
}) {
  // one Button per choice, disabled={disabled || selectedIndex !== null || revealedIndex !== undefined}
  // visually distinguish the revealed-correct and selected-wrong button when revealedIndex is set
}
```

- [ ] **Step 4: Manual verification**

Scratch-render `ChoiceButtons` with 4 choices, `selectedIndex={null}`,
no `revealedIndex` — confirm all 4 enabled and `onSelect` fires with the
right index on click. Re-render with `selectedIndex={1}` — confirm all 4
now disabled. Re-render `Leaderboard` with `size="display"` next to
`size="default"` — confirm visibly larger type on `"display"`.

- [ ] **Step 5: Commit**

```bash
git add components/Leaderboard.tsx components/AnswerTally.tsx components/ChoiceButtons.tsx
git commit -m "feat: add Leaderboard, AnswerTally, ChoiceButtons primitives"
```

---

### Task 5: Migrate guest-facing pages (`/play`, `/requests`)

**Files:**
- Modify: `app/play/[sessionCode]/PlayClient.tsx`, `app/requests/[sessionCode]/RequestsPlayClient.tsx`

**Interfaces:**
- Consumes: `TablePicker` (Task 2), `ChoiceButtons`, `AnswerTally`-adjacent copy (Task 4, `AnswerTally` itself is DJ/display-only — `PlayClient` has no tally UI, skip it here), `RequestList` + `RowAlert`-shaped alerts (Task 3), all with `size="default"`.

- [ ] **Step 1: Migrate `PlayClient.tsx`**

Replace the table-picker return block (lines 126-136) with
`<TablePicker tables={tables} onPick={joinTable} />` inside a styled `<main>`.
Replace the choices `.map(...)` block (lines 151-159) with
`<ChoiceButtons choices={currentQuestion.choices} selectedIndex={selectedChoice} revealedIndex={revealedChoiceIndex} onSelect={submitAnswer} />`.
Keep every `useState`/`useEffect`/handler function exactly as-is — only the
JSX in the four `return` statements changes. Wrap page-level text (`<h1>`,
status `<p>`s, the "Change table" button) in Tailwind utility classes for
spacing/type, using shadcn `Button` for the change-table action.

- [ ] **Step 2: Migrate `RequestsPlayClient.tsx`**

Replace the table-picker return block (lines 174-184) with `<TablePicker
tables={tables} onPick={joinTable} />`. Replace the "Up for request" block
(lines 214-231) with `<RequestList requests={requests} emptyMessage="No
requests yet — be the first." renderActions={(r) => <Button
onClick={() => upvote(r)} disabled={votedRequestIds.has(r.id)}>{votedRequestIds.has(r.id) ? 'Upvoted' : 'Upvote'}</Button>} />`.
Keep the search form, search-results list, and all handlers exactly as-is;
restyle the search form with shadcn `Input`/`Button` and the results list
rows with the same visual language as `RequestRow` (reuse `RequestRow`
directly for search results if its shape fits, since a `Track` has
`{id, title, artist, albumArtUrl}` — pass a minimal `RankedRequest`-shaped
object with `voteCount`/`rank` omitted or defaulted, builder's call on
exact reuse vs. a lighter inline row).

- [ ] **Step 3: Manual verification**

Run `npm run dev`. On `/play/<code>`: pick a table, answer a question,
confirm the chosen button disables and others do too; change table and
confirm it resets. On `/requests/<code>`: pick a table, search a track,
request it, confirm "Requested!" shows; upvote an existing request and
confirm it flips to "Upvoted" and disables; confirm the empty-state message
appears when there are no pending requests.

- [ ] **Step 4: Commit**

```bash
git add app/play/[sessionCode]/PlayClient.tsx app/requests/[sessionCode]/RequestsPlayClient.tsx
git commit -m "style: migrate guest-facing pages to shadcn primitives"
```

---

### Task 6: Migrate TV display pages

**Files:**
- Modify: `app/display/[sessionCode]/DisplayClient.tsx`, `app/requests/[sessionCode]/display/DisplayClient.tsx`

**Interfaces:**
- Consumes: `Leaderboard`, `AnswerTally` (Task 4) with `size="display"`; `RequestList` (Task 3) with `size="display"`.

- [ ] **Step 1: Migrate trivia `DisplayClient.tsx` (`app/display/[sessionCode]/`)**

Replace the tally line (line 140) and leaderboard block (lines 146-151)
with `<AnswerTally tally={tally} size="display" />` and `<Leaderboard
rows={leaderboard} size="display" />`. Keep `status === 'pending'` /
`'revealed'` conditionals and all data derivation exactly as-is; restyle
the question heading and "Correct answer" text with large, high-contrast
Tailwind classes appropriate for across-the-room viewing.

- [ ] **Step 2: Migrate requests `DisplayClient.tsx` (`app/requests/[sessionCode]/display/`)**

Replace the "Now Playing"/"Up Next" section (lines 156-171) and the
requests list (lines 173-180) with styled large-type sections, and
`<RequestList requests={requests} size="display" />` for the requests
list (no `renderActions` — display is read-only).

- [ ] **Step 3: Manual verification**

Load both display URLs at a large viewport (simulate a TV: resize the
browser window wide, or use devtools device toolbar at 1920x1080).
Confirm text reads clearly at a glance, confirm the leaderboard/tally
update live when triggered from another tab running the DJ session
control page.

- [ ] **Step 4: Commit**

```bash
git add app/display/[sessionCode]/DisplayClient.tsx app/requests/[sessionCode]/display/DisplayClient.tsx
git commit -m "style: migrate TV display pages to display-sized primitives"
```

---

### Task 7: Migrate DJ pages

**Files:**
- Modify: `app/dj/[eventId]/requests/QueueControl.tsx`, `app/dj/[eventId]/session/SessionControl.tsx`, `app/dj/page.tsx`, `app/dj/login/page.tsx`

**Interfaces:**
- Consumes: `RequestList`, `RowAlert` (Task 3), `AnswerTally`, `Leaderboard`, `ChoiceButtons`-adjacent patterns (Task 4, note `SessionControl` has no `ChoiceButtons` usage — it only shows tally/leaderboard/next/reveal controls), `components/ui/{input,button,form,label}` (Task 1), all with `size="default"`.

- [ ] **Step 1: Migrate `QueueControl.tsx`**

Replace the `_poll` reconnect alert (lines 166-170) with `<RowAlert
kind="RECONNECT_SPOTIFY" />` gated on `rowErrors._poll === 'RECONNECT_SPOTIFY'`.
Replace the requests `<ol>` (lines 171-186) with `<RequestList
requests={requests} rowAlerts={rowErrors} renderActions={(r) => (<>
<Button onClick={() => accept(r)}>Accept</Button> <Button
variant="outline" onClick={() => reject(r)}>Reject</Button> </>)} />`.

- [ ] **Step 2: Migrate `SessionControl.tsx`**

Replace the tally block (lines 101-111) with `<AnswerTally tally={tally} />`
inside the existing `currentQuestion &&` guard. Replace the leaderboard
`<ol>` (lines 112-119) with `<Leaderboard rows={leaderboard} />`. Restyle
the `Next question`/`Reveal` buttons with shadcn `Button`, keep their
`disabled` props unchanged.

- [ ] **Step 3: Migrate `app/dj/page.tsx` and `app/dj/login/page.tsx`**

Restyle both forms with shadcn `Input`/`Button`/`Label` (and `Form` if it
fits a plain `action={...}` server action — otherwise plain `<form>` with
styled children, builder's call). Restyle the events list and the
Spotify-connect status messages with `Card`/`Alert`. Keep both server
actions (`createEventAction`, `sendMagicLinkAction`) and the `redirect`
calls unchanged.

- [ ] **Step 4: Manual verification**

On `/dj/<eventId>/requests`: confirm Accept/Reject buttons still call
their handlers and row-level alerts (`NO_ACTIVE_DEVICE`, `RECONNECT_SPOTIFY`,
`ERROR`) render correctly by temporarily forcing each `rowErrors` state via
devtools or by triggering the real failure path. On
`/dj/<eventId>/session`: confirm Next/Reveal still advance state and the
tally/leaderboard update live. On `/dj` and `/dj/login`: confirm event
creation and magic-link submission still work end to end.

- [ ] **Step 5: Commit**

```bash
git add app/dj
git commit -m "style: migrate DJ pages to shadcn primitives"
```

---

### Task 8: Migrate `/find`

**Files:**
- Modify: `app/find/[eventCode]/FindClient.tsx`

**Interfaces:**
- Consumes: `components/ui/{input,card,button}.tsx` (Task 1). No cross-task primitive reuse — this page's `Match`/`Result` shapes don't match `RankedRequest`, so it gets its own styled list rows per the spec's note leaving `Command` vs. `Input` to the builder.

- [ ] **Step 1: Migrate `FindClient.tsx`**

Replace the `<input>` (line 107) with shadcn `Input`. Replace the matches
`<ul>` (lines 108-114) with a styled list of `Card`-or-plain rows, each a
`Button` calling `pickMatch(m)`, preserving the `m.name — m.tableLabel ??
'unassigned'` text. Replace the resolved-guest return block (lines 90-101)
with a styled `Card` showing the guest name, table label or "No table
assigned yet.", the floorplan `<img>` or "Map coming soon.", and a styled
"Not you?" button. Keep the empty-match message ("No match, try again.")
and both error messages ("Couldn't reach the server, try again.") verbatim.

- [ ] **Step 2: Manual verification**

Load `/find/<eventCode>`, type a name with 2+ characters, confirm matches
appear and picking one shows the resolved card with table/floorplan.
Confirm "No match, try again." appears for a nonsense query, and "Not you?"
returns to the search view.

- [ ] **Step 3: Commit**

```bash
git add app/find/[eventCode]/FindClient.tsx
git commit -m "style: migrate /find to shadcn primitives"
```

---

### Task 9: Migrate landing page and clean up legacy CSS

**Files:**
- Modify: `app/page.tsx`
- Delete: `app/page.module.css`

**Interfaces:**
- Consumes: Tailwind utilities only (no shared primitive — this page has no
  data).

- [ ] **Step 1: Migrate `app/page.tsx`**

Replace `styles.page`/`styles.main` usage with Tailwind utility classes
achieving the same centered-content layout. Keep the copy and both links
(`/dj`, `/play`) unchanged.

- [ ] **Step 2: Delete `app/page.module.css`**

Confirm no other file imports it (`grep -r "page.module.css" app`) before
deleting.

- [ ] **Step 3: Manual verification**

Load `/`, confirm it renders styled and both links navigate correctly.

- [ ] **Step 4: Commit**

```bash
git add app/page.tsx
git rm app/page.module.css
git commit -m "style: migrate landing page, drop legacy CSS module"
```
