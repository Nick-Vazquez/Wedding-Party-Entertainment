# A4: Auto-seat guests in trivia

Source: [Guest Experience & Branding Backlog](https://claude.ai/artifact/EHvSFwJhDBmj9ZcQoWMpS9), A4.
Depends on: [Epic A foundation](2026-12-03-epic-a-foundation-design.md).
Related: [A3](2026-12-03-a3-requested-by-design.md) (device state), [A4b](2026-12-03-a4b-table-majority-design.md).

## Intent

A linked guest with an assigned table never has to pick it.

## Scope

- `/play`: a linked, seated guest joins their table straight away and sees "Playing for Table 7 · Change".
- The device stores only manual picks. Without one, the current seat is read on each load, so DJ seating fixes apply.
- A manual pick wins over the assigned seat on that device.
- Seat lookup goes through the existing table-finder server path. `guests` gets no public read policy.
- Freeform, anonymous and unseated guests use the picker. Their pick is saved for A8.
- `/event`: while a trivia session is running, linked seated guests see "Trivia's starting: you're on Table 7 → Play". It appears without a reload.
- The hint shows the manually picked table when there is one.

### Device state

- All guest device state moves into `lib/domain/guestIdentity.ts`, keyed by event ID: guest ID, guest name, voter ID, table pick.
- Existing join-code keys and `tableId:<eventId>` are read once and moved over, so nobody is signed out.
- Parsing is defensive, following `resolveCachedGuest`.

## Not in v1

- Per-guest score attribution.
- Locking guests to a table.

## Approaches

When the DJ moves a guest after their phone has joined:

1. **Follow the DJ unless the guest overrode (picked).** Seating fixes apply on next load.
2. **Keep the first table.** Predictable, but late seating changes are ignored.
3. **Always follow the DJ.** "Change" would not survive a reload.

## Testing

- Vitest: effective-table rule, device state parsing and key migration.
- Playwright: seated guest skips the picker, "Change" persists, freeform guest sees the picker.

## Done when

A linked, seated guest opening `/play` never sees the picker, and "Change" still works.

## Calls made while writing (check these)

- An existing stored `tableId` is treated as a manual pick.

## Left to the builder

How "Change" is cleared or reverted, and layout.
