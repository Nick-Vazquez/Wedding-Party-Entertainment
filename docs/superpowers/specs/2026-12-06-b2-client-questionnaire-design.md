# B2: Client planning questionnaire

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), B2.
Depends on: [Epic B foundation](2026-12-06-epic-b-foundation-design.md), [B1](2026-12-06-b1-run-of-show-design.md).

## Intent

A link the DJ sends to the couple. The couple fills in songs, names, pronunciations and preferences on their phone, without an account and without seeing DJ settings. It replaces back-and-forth by email, and gives names and songs to the DJ in the shape the run of show needs. Late or missing names are the top MC failure DJs report.

DJs ask different things, so questions come in several types and DJs apply their own templates.

## Goals

- A couple completes it on a phone, and the DJ sees their songs placed in the run of show.
- New question types can be added without a migration.
- The DJ reviews what changed and approves it before anything reaches the run of show or song lists.
- DJs reuse their own questionnaires across events.

## Non-goals (not in v1)

- Couples editing the event page (branding, photos, copy). DJ-only; an "allow client edits" toggle can come later.
- Email or SMS reminders and notifications. The DJ sends the link themselves.
- File uploads.
- Several client links per event (couple and planner separately).
- Conditional questions (show B if A).

## Anti-goals

- Client answers written straight into the DJ's run of show or lists.
- A link that works through the guest join code, or that can't be revoked.

## Approaches

Storage follows the foundation's hybrid (picked there): question definitions are a zod-checked jsonb list, so a new type is a code change only, and answers live apart from DJ data until the DJ applies them.

Client access:
1. **Unguessable token stored hashed, checked by `security definer` functions (picked).** Follows the recap's RPC pattern (0048). The app has no service-role key, and this adds none.
2. **Token-scoped RLS through a custom JWT claim.** Needs JWT minting the app doesn't do today.
3. **Service-role server routes.** Introduces the first service-role key into the app for one feature.

## Scope

### Question model

`lib/domain/questionnaire.ts`: a zod discriminated union on `type`. Every question has a stable `id`, a `label`, optional `help`, and `required`.

| Type | Config | Answer | Applies to |
|---|---|---|---|
| `section` | none | none | Heading only |
| `short_text`, `long_text` | `target: none \| couple_introduction` (short text only) | string | Review only, or `events.planning.couple.introduction` |
| `single_choice`, `multi_choice` | `options: string[]`, `allowOther` | string or string[] | Shown in review only |
| `song_list` | `target: must_play \| do_not_play \| none`, `max` | SongRef[] | `event_songs` list |
| `moment_song` | `momentKey`, `allowNote` | SongRef + note | Song on the run-of-show item with that `moment_key` |
| `people` | `target: { kind: 'couple' } \| { kind: 'moment', momentKey }`, `roleHint` | `{ name, phonetic, role, partner }[]` | `events.planning.couple.people` (name and phonetic only), or people on that run-of-show item |

- Parsing never throws. An unknown or invalid question is skipped (and logged); the rest of the questionnaire still works.
- Answers are parsed per question the same way.
- A new type means a schema entry, a client input, a review renderer and an apply rule. No migration.

### Data

Migration `questionnaires`, one per event:

- `event_id` primary key (cascade), `title`, `intro` text, `questions` jsonb (the event's copy).
- `token_hash` text unique null (sha256 of the token, hex), `token_created_at`.
- `answers` jsonb not null default `{}`, keyed by question id. `answers_updated_at`, `submitted_at` null.
- `applied_answers` jsonb not null default `{}`: the answers as of the DJ's last apply, used to compute "what changed".
- `locked_at` null: after this the couple can view but not edit.
- RLS: owning DJ only. Anon reaches it only through the functions below.

Functions (`security definer`, `search_path = ''`, executable by `anon`). Each takes the token hash and does nothing for an unknown hash:

- `questionnaire_for_token(p_hash)`: returns the event name, date, DJ footer fields, title, intro, questions, answers, and whether it is submitted or locked. It returns no other event data.
- `save_questionnaire_answers(p_hash, p_answers)`: replaces `answers` while not locked. It checks `p_answers` is a JSON object under a size cap (64 KB) and sets `answers_updated_at`.
- `submit_questionnaire(p_hash)`: sets `submitted_at`. Editing after submit stays allowed until locked, and `submitted_at` keeps the first submit.

The server hashes the token before calling. The raw token never reaches the database or logs.

### Token

- 32 random bytes, base64url, in the link `/plan/[token]`.
- Only the hash is stored, so the DJ portal shows the full link once, when created ("Copy link"). After that it shows "Link created <date>", "Regenerate link" (the old link stops working) and "Turn off link" (clears the hash).
- No rate limiting in v1 (256-bit tokens). The security review before launch covers it.

### Client page `/plan/[token]`

- `noindex`, no guest identity, nothing from DJ settings. Event name, date and the DJ footer (A2) as the header.
- One scrolling form in question order, with sections as headings. Song questions use `/api/music/search` with a free-text fallback.
- Autosaves (debounced) through `save_questionnaire_answers`, so the couple can stop and come back on any device with the link.
- "Send to DJ" submits. Required questions are checked in the browser before submit; drafts may be incomplete.
- When locked: read-only, with "Your DJ has finalized the plan."
- An unknown or turned-off token shows a generic "This link isn't active. Ask your DJ for a new one." It gives no hint whether an event exists.

### DJ editor

Planning tab, "Questionnaire" section.

- Empty state: apply a template (built-in "Standard wedding", or the DJ's saved ones) or start blank.
- Question list with add, edit, delete and drag to reorder. Each type has its own small form.
- `moment_song` and `people` questions pick from the event's run-of-show items that have a `moment_key`. A question whose moment isn't in the run of show shows a warning; it still works, but its answers can't be placed until the moment exists.
- "Save as template" stores title, intro and questions as a `questionnaire` template.
- Link controls (above) and a "Lock" toggle.
- Editing questions after the couple has answered keeps answers by question id. Answers to deleted questions are dropped from the next save.

### Built-in "Standard wedding" questionnaire

Sections and questions:

- **About you:** couple names with phonetics (`people` → couple), "How should we introduce you?" (`short_text` → `couple_introduction`).
- **Grand entrance:** wedding party in entrance order, with pronunciations (`people` on `grand_entrance`); entrance song (`moment_song`).
- **Key moments:** first dance, parent dance 1, parent dance 2, cake cutting and last dance (`moment_song` each); toast speakers (`people` on `toasts`).
- **Music:** must-play (`song_list` → `must_play`), do-not-play (`song_list` → `do_not_play`), overall vibe (`multi_choice`), anything else (`long_text`).

### Review and apply

- The Questionnaire section shows a "Changes from the couple" panel when `answers` differs from `applied_answers`. The Planning tab label gets a dot.
- Each changed answer shows old and new values, and what applying it will do ("Sets the song on First dance", "Adds 3 songs to Do not play").
- The DJ applies each change, or all of them. Applying:
  - `moment_song` sets `song` and `song_note` on the matching item, replacing what was there (shown in the diff).
  - `people` replaces the matching item's people, or for a `couple` target replaces `events.planning.couple.people`.
  - A `short_text` targeting `couple_introduction` sets `events.planning.couple.introduction`.
  - `song_list` adds songs to the target list with `source = client`, skipping `sameSong` duplicates already on that list. A song the couple removed (in `applied_answers`, not in `answers`) removes the `source = client` rows on that list that `sameSong`-match it. DJ-added rows are never removed by an apply.
  - Other text and choice answers are just marked as seen.
- Then the applied values are copied into `applied_answers`.
- Applying is a server action that writes as the DJ, so it goes through the normal RLS.

## Security review before launch

New kind of user: anyone holding the link can read and write one event's answers. Review the token functions (no data beyond the listed fields, answer size cap, lock respected), check that `/plan` responses carry no other event data, and decide on rate limiting.

## Testing

- Vitest: question and answer parsing (unknown types, bad answers), diff between `answers` and `applied_answers`, the apply rules for each type, token generation and hashing.
- Playwright (mobile viewport): the couple fills the standard questionnaire, autosave survives a reload, they submit; the DJ applies changes and the first-dance song appears on the run of show. A regenerated link makes the old one show the inactive page.

## Done when

A couple completes the questionnaire on a phone, and the DJ sees their songs placed in the run of show after applying.

## Calls made while writing (check these)

- One link per event.
- Answers save as a single jsonb blob, replaced whole on every save. Only the couple writes it, so there is no merge conflict.
- The full link is shown once. A lost link means regenerating, which is the cost of storing only the hash.
- The couple can keep editing after submitting until the DJ locks.
- Answers are placed by `moment_key`, not by run-of-show item id, so they still apply after the DJ rebuilds the run of show from a template.
- Applying a `people` answer replaces that item's people rather than merging.
- Removals match by `sameSong` against client rows, with no link column to the question that created them. If two `song_list` questions target the same list, removing a song from one removes it from the list even if the other still has it. That's acceptable for v1.
- Couples cannot edit the event page in v1 (the backlog's recommendation).

## Left to the builder

Client form styling (design tokens only, mobile-first), the per-type DJ question forms, debounce timing, and how the diff is laid out.
