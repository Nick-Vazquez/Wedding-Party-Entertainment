# A3: "Requested by" and per-person votes

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A3.
Depends on: [Epic A foundation](2026-12-03-epic-a-foundation-design.md) (`MusicCatalog`, `EventConfig`, `events.branding`).

## Intent

The DJ sees who asked for each song. Votes count people, not tables. Guests are never forced to give a name.

## Scope

### Data

- `song_requests`: add `requester_guest_id uuid null references guests(id) on delete set null` and `requester_name text null`.
- `request_votes`: replace `table_id` with `voter_id uuid not null`, unique on `(request_id, voter_id)`. Existing table votes are deleted.

### Identity

- `voter_id` is a random ID per event, created on first use and saved on the device through `lib/domain/guestIdentity.ts`, keyed by event ID.
- "Person" means device. Clearing storage allows another vote, which is accepted.

### Guest request page

- No table picker and no "Change table".
- With a saved identity: "Requesting as Sarah · Change".
- Without one: a quiet "Add your name" link. No prompt, no skip button, and requesting works without it.
- A name typed here is saved the same way as at session start.

### Request API

- Takes `voterId` and an optional requester: a guest ID, or a freeform name (trimmed, 40 characters max).
- The server checks that a guest ID belongs to the event and takes the name from the guest record.
- The name is copied onto the request at submit time. Later name changes or guest list edits don't rewrite earlier requests.
- A request for an already pending track becomes a vote. The first requester is kept.
- If the pending request is anonymous, the next named requester claims it.
- Upvoting only adds a vote. It never claims a request.

### Display of names

- DJ queue: "requested by Sarah". Nothing for anonymous requests.
- Setup pane toggle `showRequesterNames` in `events.branding`, default off. When on, names also show on the guest list and `/requests/…/display`.
- The toggle hides names in the UI only. The data stays publicly readable until the security pass.

## Not in v1

- "+2 others" on a request.
- Rewriting past requests when a name changes.
- Limits on requests per person.

## Approaches

Name storage: columns on `song_requests`. A separate table would only add privacy, which is deferred.

Vote identity:

1. **Device ID (picked).** Works for anonymous guests, easy to reset.
2. **Linked guest record.** Harder to cheat, but excludes freeform and anonymous guests.
3. **Typed name.** Names collide, and anonymous guests can't vote.

## Testing

- Vitest: name validation, claim rule, ranking by voter, device ID parsing.
- Playwright: update the song request flow (no table). Cover linked, freeform and anonymous requests, and a second device voting.

## Done when

A request from a linked guest and one from a freeform guest each show the right name in the DJ queue, and two people at one table can both vote.

## Calls made while writing (check these)

- Upvoting never claims an anonymous request. Only requesting the song from search does.

## Left to the builder

Layout of the name affordance, and whether upvote gets its own endpoint.
