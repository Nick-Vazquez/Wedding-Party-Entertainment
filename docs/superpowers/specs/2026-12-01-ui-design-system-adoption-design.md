# UI Design System Adoption — Design Spec

## Context

Current frontend across all sub-apps (trivia, song requests, table finder, DJ
dashboard) is unstyled: raw semantic HTML (`<main>`, `<ul>`, `<button>`,
default browser form controls), zero `className` usage anywhere in the client
components, one near-empty `page.module.css` only on the landing page. This
spec covers adopting a design system and the plan for migrating existing
screens onto it. It does not redesign any flow, information architecture, or
component data shape — those stay as-is.

## Goals

- Install Tailwind + shadcn/ui and establish a shared visual language (type
  scale, spacing, color tokens, one light/dark theme) usable across all three
  surface types below.
- Migrate every existing page/client component to the new system without
  changing its data flow, props, or behavior.
- End up with reusable primitives (button, card, badge, input, list row) so
  future screens are styled by composition, not bespoke CSS.

## Non-goals

- No new features, no new API routes, no schema changes.
- No redesign of navigation/flows — table-picker gate, search-then-list
  patterns, etc. stay structurally identical.
- No component-level unit test additions — existing domain logic tests are
  untouched; this is markup/styling only.

## Anti-goals

- Adopting shadcn and still hand-rolling bespoke CSS per page (defeats the
  point — primitives should be reused, not duplicated per route).
- A component library that locks the TV display or DJ dashboard into a
  generic consumer-app look (ruled out DaisyUI for this reason — see prior
  conversation).

## Constraints

- Next.js 16 (App Router) + React 19, already in place — no framework change.
- No existing CSS architecture to preserve beyond `globals.css` resets and the
  two CSS variables (`--background`, `--foreground`) used for the one themed
  page; those get superseded by Tailwind/shadcn tokens.
- Realtime-driven state (Supabase subscriptions) and conditional-return state
  machines in each component are load-bearing and must not be touched beyond
  wrapping their JSX in styled markup.

## Approaches considered

Covered in the prior message: Tailwind-only, shadcn/ui on Tailwind, DaisyUI.
Decision: **shadcn/ui on Tailwind** — the three surface types (mobile guest
UI, TV display, admin dashboard) need a shared token system but genuinely
different layouts and density, which shadcn's restylable primitives support
and DaisyUI's baked theme doesn't.

## Current component inventory & data shapes

Three repeated structural patterns show up across almost every guest-facing
component — these become the primitives to build first:

**Pattern A — table-picker gate.** `PlayClient`, `RequestsPlayClient`: render
a plain `<ul>` of buttons (`tables: Table[]`, `{id, label}`) until a
`tableId` is chosen (held in localStorage), then swap to the real view.
→ becomes a `<TablePicker tables={Table[]} onPick={...} />` using
shadcn `Card` + `Button` grid.

**Pattern B — ranked list with live vote/accept actions.** `QueueControl`
(DJ), `RequestsPlayClient`, `DisplayClient` (requests) all render the same
`RankedRequest[]` shape (`{id, spotifyTrackId, title, artist, albumArtUrl,
requestedAt, voteCount, rank}`) as an `<ol>` of `#rank title — artist (votes)`
rows, with per-row inline error strings (`NO_ACTIVE_DEVICE`,
`RECONNECT_SPOTIFY`, `ERROR`) differing only in which actions (Accept/Reject,
Upvote, none) are attached. → becomes `<RequestRow request={...} actions?
/>` + `<RequestList>`, with a shared `RowAlert` for the three error variants,
using shadcn `Alert`.

**Pattern C — session/leaderboard display.** `SessionControl` (DJ),
`PlayClient`, `DisplayClient` (trivia) all consume `Question[]`
(`{id, text, choices, revealedAt?}`), `Table[]`, and derive tally/leaderboard
(`computeLeaderboard`) into the same `#rank label — count` row shape. →
becomes `<Leaderboard rows={...} />`, `<AnswerTally tally={...} />`, and
`<ChoiceButtons choices={string[]} selected disabled />` using shadcn `Table`
or styled list rows + `Badge` for rank. All three shared primitives take a
`size="display" | "default"` prop from day one: `"display"` renders large
type, high contrast, no hover/focus affordances, for the no-touch TV surface
(`/display`, `/requests/.../display`); `"default"` covers the touch-driven
mobile guest and DJ surfaces. Baked into the prop API now rather than
retrofitted, so the TV surface never regresses to a scaled-down phone view.

Remaining one-off screens: `FindClient` (search-as-you-type with debounced
match list, `Match[]`/`Result` shapes — becomes a `Command`/`Input` + list
pattern), `DjLogin`/`DjDashboard` (plain forms — shadcn `Form` + `Input` +
`Button`), `app/page.tsx` (landing — restyle only, no data).

## What's decided

- Tailwind + shadcn/ui, installed via `npx shadcn init` against the existing
  Next.js app; keep `app/globals.css` for the Tailwind layer directives only,
  drop the old `--background`/`--foreground` vars in favor of shadcn's theme
  tokens (CSS vars in `globals.css`, one theme — no dark/light toggle unless
  asked for).
- Build the three shared primitives (TablePicker, RequestRow/RequestList,
  Leaderboard/AnswerTally/ChoiceButtons) first as their own components under
  a new `components/ui/` (shadcn-generated) and `components/` (app-specific)
  split, then migrate each page to use them.
- Migration order: shared primitives → guest-facing pages (`/play`,
  `/requests`) → display pages (`/display`, `/requests/.../display`) → DJ
  pages (`/dj/*`) → `/find` → landing page. Guest-facing first since that's
  what wedding attendees actually see.
- No visual redesign beyond what shadcn's defaults + Tailwind give for free;
  polish (brand color, custom TV-display typography) is a fast follow once
  primitives are in place, not blocking this migration.

## Directory layout and verification (settled)

- `components/ui/` holds shadcn-generated primitives; `components/` (top
  level) holds the three cross-page primitives from Pattern A/B/C above,
  since each is reused by 2-3 routes. Everything else stays colocated under
  its `app/<route>/` folder exactly as today — this is a restyle of existing
  files in place, not a directory restructure.
- No new automated tests, per non-goals. Each migration stage is "done" when
  a manual click-through of that page's existing states (table-picker gate,
  realtime update arriving, each error string, empty-list state) still
  behaves identically to pre-migration — checked by hand against the
  behavior already documented in each component's inline comments, not by
  new test coverage.

## What's left to the builder

- Exact Tailwind theme tokens (brand color, font) — shadcn defaults are fine
  to start; swap later.
- Whether `FindClient`'s debounced search list uses shadcn `Command` or a
  plainer `Input` + list — builder's call based on what reads cleaner once
  built.
- Responsive breakpoints for DJ dashboard vs. guest mobile pages.
