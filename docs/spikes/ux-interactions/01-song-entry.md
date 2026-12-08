# 01 — Song entry: manual entry as a reversible next step

**Raised:** 2026-12-07, manual testing (Must play / Do not play lists)
**Status:** Decided 2026-12-07
**Standards recorded:** S1 (inline clear), S2 (reversible step for fallback entry)

## Gripe

- The artist should only be needed when the catalog search doesn't find the song.
- Before manual entry, show only the song title input and the search results.
- A forward arrow means "next step": it opens manual entry and moves focus to the **optional** artist input.
- The same arrow pointing the other way means "go back": it closes artist entry and returns to song search. It never touches the title.
- New standard: freeform, medium-length inputs get an `x` clear action. Examples: song and artist in the request pane and the DJ pane.

## Current behaviour

`components/SongPicker.tsx` renders all three controls in one wrapping row every time:

```
[ Search for a song      ] [ Artist (for typed songs) ] [Use as typed]
  result rows…
```

- "Artist (for typed songs)" is implementation language.
- On a 375px phone the row wraps into three stacked controls. The fallback path crowds out the primary task (search, then tap a result).
- "Use as typed" stays disabled until both fields are filled. Nothing explains why.
- Inputs are `h-8` (32px), below the 44px touch-target minimum.

One component, four call sites:

| Call site | User |
|---|---|
| `app/dj/[eventId]/(tabs)/planning/SongsSection.tsx` (Must play, Do not play) | DJ |
| `app/dj/[eventId]/(tabs)/planning/RunOfShowItemEditor.tsx` | DJ |
| `app/plan/[token]/inputs/SongListInput.tsx` | Couple |
| `app/plan/[token]/inputs/MomentSongInput.tsx` | Couple |

The guest request pane (`app/requests/[sessionCode]/RequestsPlayClient.tsx`) and the DJ Live track search (`app/dj/[eventId]/(tabs)/live/LivePanel.tsx`) don't use `SongPicker`. They only get the S1 clear action.

## Target interaction

```
search          [ Septembre                (⊗) ] [Manual →]
                  September — Earth, Wind & Fire
                  September — Taylor Swift

manual          [ Septembre                (⊗) ] [← Search]
                [ Artist (optional)        (⊗) ] [  Add   ]
                  (results stay; artist refines them, see D4)
```

| State | Enters via | Shows | Exits |
|---|---|---|---|
| `search` | initial, `← Search`, any commit | title, results, `Manual →` (only while the title has text) | `Manual →` or Enter in title: goes to `manual` and focuses the artist input. Tapping a result commits the catalog song and resets. |
| `manual` | `Manual →` | title, artist, `← Search`, `Add`, results | `← Search` or Escape: goes to `search`, clears the artist, keeps the title, focuses the title. `Add` or Enter in artist: commits the free-text song and resets. Tapping a result commits the catalog song and resets. |

## Design issues and recommendations

### D1. Arrow placement: toggle in one slot

The forward and back arrows share **one slot** at the trailing edge of the title row. The button flips between `Manual →` and `← Search`. Reversing the direction in the same spot is what makes the round trip legible: spatial memory says "the thing I pressed undoes itself".

**Risk:** a bare `→` next to a search field reads as "submit search", because search buttons use that glyph. Search here runs live, so pressing it by mistake is harmless (it just opens manual entry). It still teaches the wrong model.

**Recommendation:** keep a short text label with the arrow: `Manual →` and `← Search`. Don't go icon-only.

Alternative considered: a "Not listed? Enter it manually →" row at the bottom of the results, where the user notices the song is missing. It's better for discovery but breaks the same-slot reversal, because `←` would have to live somewhere else. Rejected for that reason.

### D2. Committing is a separate control, not a second `→`

If `→` also meant "add the song" in step 2, one glyph would do two things: reveal a field, then save to the list (the DJ lists POST immediately). An add you can't predict is worse than one extra button.

**Recommendation:**
- Arrows navigate. `Add` commits.
- Use `enterKeyHint` to carry the "next step" feel onto the phone keyboard:
  - Title input in `manual`: `enterKeyHint="next"`. Enter moves focus to the artist input.
  - Artist input: `enterKeyHint="done"`. Enter adds the song.
- iOS and Android draw these labels on the return key, so the keyboard reinforces the flow without extra UI.

### D3. Artist optional: domain change required

Today `artist` is **required** in `songRefSchema` (`lib/domain/songRef.ts`, `min(1)`). Without a catalog id, `sameSong` (`lib/domain/songMatch.ts`) identifies a song by normalised title **plus** artist. Making the artist optional in the UI only means also deciding what an artist-less song matches:

| Option | DNP "Macarena" (no artist) vs. a guest request for "Macarena — Los del Río" | Must-play dedupe for "Hello" (no artist) vs. "Hello — Adele" |
|---|---|---|
| A. Empty artist never matches | No flag. **The DNP list is silently useless.** | Both kept |
| B. Empty artist matches on title only | Flagged | Treated as a duplicate. `SongListInput` silently drops the second song. |
| C. Keep the artist required | n/a | n/a |

**Recommendation: B.**
- For DNP, a false-positive flag is cheap: the DJ sees the flag and decides. A missed flag is the failure that matters.
- Fix `SongListInput`'s silent drop at the same time. A duplicate should say "Already on the list", as `SongsSection` already does on a 409. That's a separate S-candidate: never drop input silently.
- Requires: `songRefSchema.artist` allows an empty string or null, `sameSong` gets a title-only branch when either artist is empty, plus tests.

### D4. Should the artist refine the search?

Once the user has typed an artist, re-query with `"{title} {artist}"`. That often finds the catalog match, which brings album art and a real track id (stronger DNP matching than D3's title-only fallback). **Recommendation:** yes, debounced like the title. `Add` stays available so the user is never blocked.

### D5. Two `x` glyphs

The arrow redesign removes the earlier collision between the artist field's inline clear and a cancel `✕`. The only `x` left is the S1 inline clear (`⊗`, inside the field).

### D6. Touch targets

- Inline clear: about 20px visually, at least 44px hit area.
- The arrow toggle and `Add`: at least 44px tall.
- The global `h-8` input height is tracked in `docs/ui-ux-mobile-review.md`.

## Decisions

Recorded 2026-12-07. See the [implementation log](implementation-log.md), D-1.

- **D3 → C (user):** the artist stays required. `songRefSchema` and `sameSong` are unchanged. The manual field is labelled **Artist** (not "optional"), and `Add` stays disabled with the hint "Add the artist to save a song that isn't in the catalog" until it has a value. The "Artist (optional)" label in the target sketch above is superseded.
- **D1:** labelled arrows, `Manual →` and `← Search`, in one slot. Not icon-only.
- **D4:** yes. A typed artist refines the catalog search: the debounced query becomes `"{title} {artist}"`.

## Open questions (resolved, see Decisions)

1. **D3:** is the artist optional with title-only matching (B), or does it stay required (C)?
2. **D1:** keep a text label on the arrow, or go icon-only?
3. **D4:** should the artist refine the search?

## Test gap

`SongPicker` has no component tests. Cover:
- `Manual →` hidden while the title is empty.
- `← Search` keeps the title and clears the artist.
- Enter in the title (manual state) focuses the artist; Enter in the artist adds.
- Picking a result while in `manual` commits the catalog song and resets.

If D3 goes with B, add `sameSong` tests: an empty artist matches on title; a non-empty artist still requires an artist match.
