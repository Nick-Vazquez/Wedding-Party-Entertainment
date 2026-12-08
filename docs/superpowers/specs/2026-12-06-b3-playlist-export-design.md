# B3: Playlist export

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), B3.
Depends on: [Epic B foundation](2026-12-06-epic-b-foundation-design.md), [B1](2026-12-06-b1-run-of-show-design.md), [B2](2026-12-06-b2-client-questionnaire-design.md).

## Intent

The event's songs already live in the run of show (B1) and the song lists (foundation, filled partly through B2). Instead of a separate playlist builder, B3 exports them, so the DJ can prep crates in Serato, rekordbox or VirtualDJ, or get a streaming playlist. None of those DJ apps has a public API to push crates into, so CSV and a printable list are the main path.

## Goals

- One click produces a CSV in run-of-show order that opens cleanly in a spreadsheet.
- A printable song list for crate prep.
- A Spotify playlist for DJs who connect their own account.

## Non-goals (not in v1)

- Two-way sync with Spotify.
- Matching tracks against the DJ's local library.
- Pushing crates into DJ software.
- Exporting to the C1 provider (added when C1 lands, if that provider has playlists).

## Anti-goals

- An export that silently drops songs. Anything that can't be exported is listed.

## Approaches

1. **Read-only export from existing data, behind a `PlaylistExporter` interface (picked).** No new storage; the vendor stays out of UI and routes.
2. **A standalone playlist builder.** Duplicates B1 and B2 (parked in the backlog).

## Scope

### What gets exported, in order

1. Run-of-show moments that have a song, in item order: moment title, planned time, song, song note.
2. Must-play, in list order.
3. Approved pre-event guest requests (`song_requests` with `pre_event = true` and status `accepted` or `played`), most-voted first.
4. Do-not-play, as its own section. It goes in the CSV and the printable list, never in a playlist.

Exact duplicates are removed across the playable sections, keeping the first (highest) section, and within do-not-play on its own. Two songs are exact duplicates if they have the same ISRC (any case), the same provider and track ID, or (see rule 4) identical title and artist ignoring case and spacing. The export does not use `sameSong`: it deliberately treats remixes, live and acoustic versions as one song for do-not-play, and using it here would silently drop versions the DJ listed (an anti-goal).

1. Every run-of-show moment with a song gets its own row, even if the song repeats. Those songs still remove later must-play and request duplicates. The playlist holds each song once.
2. When a duplicate is dropped, the kept song fills in a missing ISRC, provider and track ID (as a pair) and album art from it. The playlist de-duplication does the same.
3. If the kept row has no note, it takes the dropped duplicate's note. Moments never copy notes from each other.
4. Title and artist matching applies only when at least one of the two songs has neither an ISRC nor a provider track ID. Two songs that both have identifiers match only by ISRC or provider and track ID, so a clean and an explicit version are both kept.

A pure function in `lib/domain/songExport.ts` assembles this list. Vitest-covered.

### CSV

- Route handler `/api/dj/[eventId]/export/songs.csv`, owning DJ only, `Content-Disposition: attachment`, file name from the event name.
- Columns: `section`, `order`, `moment`, `planned_time`, `title`, `artist`, `isrc`, `note`, `source`.
- UTF-8 with BOM, so Excel shows accents correctly. RFC 4180 quoting.
- Cells starting with `=`, `+`, `-` or `@` are prefixed with `'` to stop formula injection. Titles and notes come from guests and couples.

### Printable list

- `/dj/[eventId]/export/print`, print CSS, the same sections, with checkboxes for crate prep.
- An empty event renders a page saying so.

### Spotify connect hardening

The connect flow used the DJ's user ID as the OAuth `state`. That ID is publicly readable from `events`, so someone could send a signed-in DJ a crafted callback link that attaches another Spotify account, and exported playlists would then land in it. `state` becomes a random value held in a short-lived httpOnly cookie and checked on callback; the DJ is taken from the session, never from the URL.

### Spotify playlist

- Interface `PlaylistExporter` in `lib/domain`: `createPlaylist(name, songs): Promise<{ url, exported, skipped }>`. A Spotify implementation sits in `lib/spotify`.
- Needs the `playlist-modify-private` scope. The current scopes are `user-read-playback-state user-modify-playback-state`, so the scope is added to the authorize URL.
- `dj_spotify_tokens` stores no granted scopes today. Migration: add `scope text null`, filled from the token response's `scope` on connect and refresh. A null scope or one without `playlist-modify-private` shows "Reconnect Spotify to export playlists." A 401 from Spotify at export time, or no access token, shows the same message. A 403 shows "Spotify refused this account. It may need to be added to the app's allowed users. If it already is, reconnect Spotify and try again." with a reconnect link. If either arrives after the playlist was created, the message also says an incomplete playlist may be in Spotify. An error reading the stored token is reported as a failure, not a reconnect.
- Songs are added with `POST /v1/playlists/{id}/items` (the `/tracks` path was removed for development-mode apps in February 2026), at most 100 per call. The playlist is created with `POST /v1/me/playlists`.
- It creates a new private playlist on each export ("<event name> — Run of show"). It never edits an earlier one.
- It includes songs with a Spotify `providerTrackId`. Free-text songs are reported as skipped, by name, on the result screen.
- Each connected DJ counts against Spotify's 5-user development-mode cap. The button notes it.

### Export tab

Replaces the "coming soon" stub at `/dj/[eventId]/(tabs)/export` with three actions: "Download CSV", "Printable list" and "Create Spotify playlist" (or "Connect Spotify"). It shows the counts for each section.

## Testing

- Vitest: list assembly (order, de-duplication, do-not-play kept out of playlists), CSV escaping and the formula-injection prefix, Spotify exporter with a fetch stub (skipped songs, scope error).
- Playwright: download the CSV and check its header and order; open the printable list.

## Done when

One click produces a playlist in run-of-show order, and the CSV opens cleanly in a spreadsheet.

## Calls made while writing (check these)

- Accepted and played pre-event requests are included, so a re-export after the night keeps them. Pending ones aren't approved yet.
- Free-text songs are skipped, not searched by title, in the Spotify export. A title search can pick the wrong recording.
- Each export makes a new playlist. Updating one in place is close to the two-way sync that's out of scope.

## Left to the builder

The Export tab layout and the result screen (design tokens only), and the CSV file name format.
