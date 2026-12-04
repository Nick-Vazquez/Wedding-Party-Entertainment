# A5: All-night display

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A5.
Depends on: [Epic A foundation](2026-12-03-epic-a-foundation-design.md), [A2](2026-12-03-a2-dj-profile-footer-design.md), [A3](2026-12-03-a3-requested-by-design.md), [A4b](2026-12-03-a4b-table-majority-design.md).

## Intent

The big screen is blank whenever trivia isn't running. It should stay useful all night, run for 5 hours on a venue laptop, and not tie the DJ to one music service.

## Scope

### Scenes

| Scene | Shows |
| --- | --- |
| Welcome | Logo, event name, large QR code, join code, "find your table" |
| Now playing | Current track, album art, next 3 when known, requester names if the A3 toggle is on |
| Announcement | One line of large text |
| Trivia | Existing question screen |
| Standings | Table rankings |

### Which scene shows

A pure function in `lib/domain` decides, in this order:

1. An unexpired announcement (default 60 seconds).
2. Trivia, while a session runs. Standings follow each reveal, and show for 2 minutes after the session ends.
3. The DJ's pick, or the rotation.

Rotation covers welcome and now playing, 20 seconds each by default. Now playing is skipped when nothing is set. The display runs the timer itself.

### Data

- Migration: `display_state` with `event_id` (primary key), `scene` (null means rotate), `rotation jsonb`, `announcement`, `announcement_until`, `now_playing jsonb`, `now_playing_source` (`manual` default, or `spotify`), `updated_at`. Realtime on, public read, DJ write.
- Record when a session finished, to time the standings.
- No row means rotate with defaults.

### Now playing

- `NowPlayingSource` interface in `lib/domain`, returning the current track and any upcoming tracks as provider-neutral `Track`s.
- Manual (default): the DJ taps a queued request, or searches through `MusicCatalog`. Choosing a queued request marks it played. No "next 3".
- Spotify (optional, if connected): uses the existing queue snapshot and its played marking. Choosing this source allows the display to read the snapshot.
- Spotify polling stays on the DJ's page. The live panel runs it too and says to keep the page open.

### DJ live panel

Phone-sized panel on the DJ event page: scene buttons, Rotate, announcement box, now playing source and track.

### Setup pane

A Display section with the default rotation scenes, seconds per scene and announcement duration. Stored in `events.branding`.

### Running all night

- The page works with no trivia session, and picks up a session created later without a reload.
- Realtime reconnects after a network drop and refetches state. Rotation continues while offline.
- Screen Wake Lock (reacquired when the tab becomes visible), hidden cursor, full-screen button.
- Failed requests keep the last good content on screen. No error screens.
- The display only reads. It never writes.
- DJ footer per A2.

## Not in v1

- Top requests and photo slideshow (v1.1).
- "Up next" from run of show (B1).
- Server-side Spotify polling.
- DJ software bridge (C2).

## Approaches

1. **`display_state` table, display computes rotation (picked).** Survives short drops.
2. **Server drives the current scene.** Screens stay in sync, but needs a scheduler and freezes offline.
3. **A route per scene.** Simple to build, but navigation and reloads are fragile over 5 hours.

## Testing

- Vitest: scene selection (precedence, expiry, rotation, empty now playing), source mapping.
- Playwright: display with no session, scene change from the panel, announcement, trivia takeover and return.

## Done when

The display runs a whole evening untouched, switches to trivia and back on its own, and an announcement appears within 2 seconds.

## Calls made while writing (check these)

- An announcement also covers trivia.
- Standings appear about 10 seconds after a reveal.
- `/requests/…/display` is left as it is.

## For the later security pass

The queue snapshot route takes `djUserId` from the request body.

## Left to the builder

Scene layouts (design tokens only), transitions and reconnect details.
