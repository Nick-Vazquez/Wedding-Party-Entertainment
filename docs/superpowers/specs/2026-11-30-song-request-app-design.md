# Song Request App — Design Spec

## Context

Third sub-app in the "day-of wedding" platform, alongside the DJ trivia app
(`docs/superpowers/specs/2026-11-30-dj-trivia-app-design.md`) and future
sub-apps not yet speced. Reuses that app's conventions: Next.js (App
Router) + Supabase (Postgres, Realtime, Auth), same `/dj`, `/play`,
`/display` route-group split, guests identified by table (not account),
join code as the live-session identifier.

New here: integration with the Spotify Web API, both to search tracks and
to drive/read the DJ's actual playback queue.

## Purpose & success criteria

- Guests search for a song from their phone and submit a request; requests
  accumulate upvotes from other guests, forming a live-ranked request list.
- DJ reviews the ranked list and accepts a request, which pushes it onto
  the DJ's actual Spotify playback queue — no manual search/add by the DJ.
- If the DJ opts in, the big screen shows both the live vote-ranked request
  list and a "Now Playing / Up Next" strip mirroring what's actually
  queued in Spotify.
- Success = a DJ can run a reception with guests actively requesting and
  voting, accept requests with one tap, and have the accepted song
  actually play next — without ever opening the Spotify app themselves.

## Scope (v1)

In scope:
- Three route groups, mirroring the trivia app:
  - `/dj` — DJ dashboard: connect Spotify account, create event, review
    live request queue, accept/reject/reorder, manage tables.
  - `/play/[sessionCode]` — guest view, no auth. Guest picks a table, then
    searches Spotify and submits song requests, upvotes others' requests.
  - `/display/[sessionCode]` — public, read-only. Shows the live
    vote-ranked pending-request list, plus (only if the DJ enables it) a
    "Now Playing / Up Next" strip mirroring Spotify's actual queue.
- DJ connects their own Spotify account via OAuth (Premium required —
  the queue-add and queue-read endpoints are Premium-gated).
- One request per guest table per song (a table can upvote the same song
  only once); a table can submit multiple distinct song requests.
- DJ accept action calls Spotify's queue endpoint directly — the song is
  actually queued on the DJ's active playback device.
- DJ can toggle "show my Spotify queue publicly" per event; off by
  default (DJs on a set they're not narrating between might not want their
  manual picks visible).

Out of scope (deferred):
- Guest accounts/identity — same as trivia app, table-only.
- Multi-device Spotify Connect handling beyond "whatever device is
  currently active" — v1 does not let the DJ pick a target device in-app.
- Removing/reordering songs *inside* Spotify's queue once sent — once
  accepted and pushed, it's out of our hands (Spotify's queue API has no
  remove/reorder endpoint at all, for anyone).
- Rate-limit backoff tuning beyond a fixed poll interval — no adaptive
  polling in v1.
- Explicit-content filtering, duplicate-request merging across spelling
  variants, or genre/vibe restrictions on search results.

## Prerequisites

- A Spotify app must be registered (client ID/secret, redirect URI) before
  any OAuth work starts — this is step zero, not a mid-build task.
- Manual verification (Task equivalent to the trivia app's Task 10) needs
  a real Spotify Premium account logged in on an active device; there is
  no sandbox/mock for the queue endpoints.

## Stack

- Next.js (App Router), Supabase Postgres + Realtime — same as trivia app.
- Spotify Web API:
  - `GET /v1/search` (type=track) for guest-facing search. Uses an
    app-only client-credentials token (no user auth needed, same token
    reused across all events).
  - Authorization Code flow (`user-read-playback-state`,
    `user-modify-playback-state` scopes) for the DJ's account — token
    stored server-side, refreshed on expiry.
  - `POST /v1/me/player/queue` to push an accepted request.
  - `GET /v1/me/player/queue` to read currently-playing + queue, for the
    public mirror.

## Data model

- `events` (id, dj_user_id, name, join_code) — from trivia app, reused;
  add `spotify_queue_public boolean default false`.
- `tables` (id, event_id, label) — reused as-is.
- `dj_spotify_tokens` (dj_user_id, access_token, refresh_token,
  expires_at) — one row per DJ account; access token refreshed lazily on
  use.
- `song_requests` (id, event_id, spotify_track_id, title, artist,
  album_art_url, status, requested_at) — `status` one of `pending`,
  `accepted`, `rejected`, `played`. My call: without a terminal `played`
  state, the DJ's accepted list grows unbounded across a whole reception.
  Transition to `played` either automatically (accepted request's track
  ID matches `spotify_queue_snapshot.now_playing`) or via a manual
  "mark played" button on `/dj` — builder's choice which ships first,
  both are cheap once the snapshot poll exists.
- `request_votes` (id, request_id, table_id, voted_at) — unique on
  `(request_id, table_id)`; a table's upvote. Row count per request is
  the vote tally — no denormalized counter column, same "plain query, no
  streaming aggregate" call the trivia app made for its leaderboard.
- `spotify_queue_snapshot` (event_id primary key, now_playing jsonb,
  queue jsonb, fetched_at timestamptz) — single row per event, overwritten
  on each poll; this is the row Realtime fans out to `/display`, so the
  display route never needs the DJ's Spotify token.

## Realtime flow

1. Guest submits a search query → server calls Spotify search with the
   app-only token, returns results to the client (no DB write yet).
2. Guest taps a result → insert into `song_requests` (status `pending`)
   if not already requested for this event, else just insert a
   `request_votes` row crediting the guest's table (submitting is an
   implicit upvote).
3. Another guest upvotes an existing pending request → insert
   `request_votes` row (unique constraint stops a table double-voting).
4. Realtime pushes `song_requests`/`request_votes` changes → `/dj` and
   `/display` recompute the ranked list (vote count per request, same
   plain-query approach as the trivia leaderboard).
5. DJ taps "accept" on a request → server action calls
   `POST /me/player/queue` with the DJ's token, then updates that row's
   status to `accepted`. Reject just flips status to `rejected`; both
   remove it from the live pending list.
6. If `spotify_queue_public` is true for the event, a server-side poller
   (triggered by the DJ session page staying open — a `setInterval` fetch
   from the already-mounted `/dj` session client, same lifetime as the
   trivia app's realtime subscription) hits `GET /me/player/queue` every
   3 seconds, writes the result into `spotify_queue_snapshot`, and
   Realtime fans that row out to any subscribed `/display` clients.

## Edge cases

- Same song requested by two different tables: second table's tap is
  just a vote on the existing `pending` row, not a duplicate — dedupe on
  `(event_id, spotify_track_id)` where status is `pending`.
- DJ's Spotify token expires mid-event: refresh transparently on the
  accept action using the stored refresh token; if refresh itself fails
  (DJ revoked access), surface a clear "reconnect Spotify" state on `/dj`
  rather than a silent failure.
- DJ has no active Spotify device (nothing playing anywhere), most likely
  on the very first accept of the night before the DJ has started
  playback themselves: Spotify's queue endpoint returns an error in this
  case — surface it on the DJ accept button with explicit guidance
  ("Start playback on a device first"), not a generic error; request
  stays `pending` until accept actually succeeds.
- `spotify_queue_public` toggled off mid-event: `/display` stops
  rendering the Now Playing/Up Next strip on the next realtime push; the
  vote-ranked pending list is unaffected either way.
- Guest tries to vote on a request that was just accepted/rejected by the
  DJ (race): vote insert is harmless (unique constraint still applies)
  but UI should optimistically remove accepted/rejected items from the
  guest's visible list on the same realtime event the display/DJ views
  use, so it doesn't look like a vote is sitting on a dead request.

## Approaches considered

- **Spotify tie-in: auto-push vs. manual.** Chosen: auto-push — DJ accept
  action calls Spotify's queue endpoint directly via OAuth. Rejected:
  manual-only (DJ reads the ranked list and queues songs themselves in
  the Spotify app) — simpler, no OAuth/Premium requirement, but loses the
  "one tap and it's actually queued" payoff that's the point of the
  feature.
- **Public display: mirror Spotify's live queue only vs. both panels.**
  Chosen: both panels — live vote-ranked pending list alongside a
  Spotify-queue mirror strip. Rejected: Spotify-mirror-only — true to
  what's actually coming up, but loses the visible vote competition that
  makes the request feature interactive for guests.
- **Where the Spotify-queue poll runs.** My call: piggyback on the DJ's
  already-open `/dj` session page client (same lifetime pattern as the
  trivia app's realtime subscription) rather than a standalone
  cron/worker process — the existing stack has no persistent worker
  infra, and polling only needs to run while a DJ is actively running an
  event. Tradeoff: if the DJ closes that tab, the public mirror goes
  stale until they reopen it; acceptable for v1 given `spotify_queue_public`
  defaults off and is an opt-in bonus display, not core functionality.

## Testing

- Core logic to unit test: request dedupe-by-track-id, vote-tally
  aggregation query, Spotify token refresh decision (expired vs. valid),
  queue-snapshot-to-display-state mapping.
- Spotify API calls (search, queue push, queue read) and the three-way
  realtime sync are best verified manually against a real Spotify
  Premium account during this iteration, same call the trivia app made
  for its realtime round trip — not worth mocking Spotify's API for a
  full e2e harness yet.
