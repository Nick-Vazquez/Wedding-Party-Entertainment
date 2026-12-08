# UI/UX review: mobile responsiveness and design system

Reviewed on 2026-12-06 against `main` at `7e4b287`.

Most findings come from reading the code: layouts, `app/globals.css`, the shadcn primitives in `components/ui/`, and the guest and DJ pages. Pixel sizes are worked out from the Tailwind classes. Only the song request overflow (bug 6) was reproduced in a browser.

## Status

Fixed on branch `worktree-mobile-ui-review`: bugs 1–6, plus the color, font, radius and dark-mode setup problems listed under "Design system". All were verified at 320px wide with Playwright against seeded events, and the e2e suite passes. Still open: the "Live display" link on the guest hub, small touch sizes outside the fixed screens, and the missing layout and form-control components.

How each was fixed:

1. `ChoiceButtons`: choices are at least 48px tall. The pick is filled with the primary color. On reveal, choices lock with `aria-disabled` (base-ui's `focusableWhenDisabled`), so nothing fades: the correct answer is filled with a check, a wrong table answer is red with an ✗, and the rest are muted.
2. `components/GuestPage.tsx` replaces the copied guest wrappers and adds `w-full`. The DJ tabs layout and account page get `w-full` too.
3. The DJ tab list scrolls sideways (scrollbar hidden), scrolls the active tab into view, and is 40px tall. The global `overflow-x: hidden` is gone.
4. `components/ActionForm.tsx` (`useActionState`, plus `SubmitButton` using `useFormStatus`) replaces the redirect-with-`?saved=` pattern on the settings and guests pages, including `JoinCodeCard` and `RecapCard`. Actions call `refresh()` or `revalidatePath()` and return `{ error }` for validation failures. Tables moved up under Apps. Guest rows wrap, and Remove asks for confirmation. The e2e tests now wait for the inline "Saved." message instead of a URL.
5. `GuestGate` is a `<form>`, so Enter/Go submits it. Name matches are full-width rows at least 44px tall.
6. See below.

## Top usability bugs

### 1. Trivia answer buttons are broken on phones

Files: `components/ChoiceButtons.tsx`, `components/ui/button.tsx`

- **Tiny tap targets.** Each choice is a `Button` with `h-auto` and no vertical padding, so an answer is about 22px tall. The touch guideline is 44px.
- **Your pick doesn't show.** The picked answer uses the `secondary` variant. That color is almost white (`oklch(0.97 0 0)`), so it barely differs from `outline`. Its hover color is `bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]`, and neither `--secondary` nor `--foreground` is defined (the tokens are `--color-secondary` and `--color-foreground`). The value is invalid when computed, so the background is dropped. On touch devices the hover state stays on after a tap, so the picked answer turns transparent and looks unselected.
- **The reveal is faded.** On reveal every choice gets `disabled`, and `disabled:opacity-50` fades them all, including the correct answer.

Fix: give choices a 44px+ minimum height and padding. Use a strong selected style (`default`, or a ring). Style the revealed state through `aria-disabled` or a data attribute instead of `disabled`. Fix the color variables (see "Design system" below).

### 2. Guest pages shrink to fit their content

Files: `app/globals.css`, and every guest page

`body` is a column flexbox. In a column flexbox, `mx-auto` on a child uses up the free space across the row and turns off `align-self: stretch`, so `<main className="mx-auto max-w-lg ...">` is only as wide as its content. Two problems follow:

- Page width jumps between states (waiting, question, picking a table), and short content such as the table picker or link cards renders narrow.
- With `white-space: nowrap` text (`truncate`), the minimum width of the content is the whole line, so `<main>` grows past the screen. That causes bug 6.

`LivePanel` already patches this with `w-full`. The same `mx-auto flex max-w-lg flex-col gap-4 p-4` wrapper is copied 18 times across 10 files.

Fix: one shared `GuestShell` or page-wrapper component with `w-full`, or drop `display: flex` from `body`.

### 3. The DJ tab bar runs off the screen, and the overflow is hidden

Files: `components/DjEventTabNav.tsx`, `components/ui/tabs.tsx`, `app/globals.css`

The 6 tabs (Settings, Live, Guests, Trivia, Song Requests, Export) sit in a `w-fit` `TabsList` with `whitespace-nowrap` triggers. At about 375px wide they're wider than the screen. `html, body { overflow-x: hidden }` then cuts them off, so the last tabs can't be reached. That global rule also hides every other overflow bug, and on iOS Safari it doesn't reliably stop sideways scrolling anyway.

Fix: make the tab list scroll sideways (`overflow-x-auto`, `max-w-full`), or switch to a menu below `sm`. Remove the global `overflow-x: hidden` and fix the overflows it hides.

### 4. Saving one settings card throws away edits in the others

Files: `app/dj/[eventId]/(tabs)/settings/page.tsx`, `app/dj/[eventId]/(tabs)/guests/page.tsx`

- The settings page has about 10 separate `<form>` cards, each with its own Save button. Each Save redirects and reloads the page, which wipes unsaved changes in every other card. No Save button shows that it's working.
- On a phone the page is a very long scroll, and Tables, which you need before trivia, comes last.
- On the guests page each guest is a row of forms (name input, `<select>`, Save, Remove). The inner form doesn't wrap on narrow screens, and Remove deletes straight away with no confirmation.

Fix: one form per section with a shared submit, or auto-save per field. Add `useFormStatus` pending states. Move Tables up. Let guest rows wrap or stack on mobile, and confirm before Remove.

### 5. The guest name screen can't be submitted from the keyboard

File: `app/event/[sessionCode]/GuestGate.tsx`

The name prompt is a blocking popup (`disablePointerDismissal`, no close button) with no `<form>`. The phone keyboard's Go/Enter key does nothing, so the guest has to close the keyboard and tap Continue. The "Is this you?" name matches are about 28px tall.

Fix: wrap the input and Continue in a `<form onSubmit>`, and make each match a full-width row at least 44px tall.

### 6. Long song titles push the Request button off-screen (fixed)

Files: `app/requests/[sessionCode]/RequestsPlayClient.tsx`, `components/RequestRow.tsx`

Reproduced at iPhone SE width (320px) with long stubbed search results: `<main>` rendered 512px wide and the Request buttons sat at x=484, past the edge of the screen. The cause is bug 2. The unwrapped title text sets how wide `<main>` gets, so `truncate` never has a narrower box to cut against.

Fixed on this branch:

- The request page's `<main>` gets `w-full`.
- The title column gets `min-w-0`, and the art and buttons get `shrink-0`.
- A new `components/TrackTitle.tsx` puts the artist on its own line below `sm`, and keeps `Title — Artist` on one line from `sm` up. It's used by the search results and by `RequestRow` (phone size; the big-screen size is unchanged).

## Other issues

- **Half-applied dark mode.** The shadcn primitives include `dark:` styles. Tailwind v4 turns those on when the device is in dark mode, but no dark colors are defined. Guests in dark mode, likely common at evening events, get grey inputs, outline buttons and tabs on a white page.
- **Phone guests can open the big-screen view.** The guest hub links to "Live display" (`/display/[code]`). That view puts `text-6xl` text next to a QR code sized at `55vmin`, which doesn't fit a phone. Remove the link from the guest hub.
- **Small default touch sizes.** `base-nova` defaults are tuned for dense desktop use: buttons, inputs and tabs are `h-8` (32px), and `size="sm"` buttons are 28px. Checkboxes on the settings page are `size-4` (16px).
- **Small links on the DJ event list.** Only the event name is a link (`/dj`), not the whole card.

## Design system: scalability

### What works

- shadcn components on base-ui, with `cva` variants and `cn` class merging.
- No hard-coded colors outside `components/ui/`. Every color goes through a shared variable.
- Domain components (`RequestRow`, `Leaderboard`, `ChoiceButtons`) share a `size: 'default' | 'display'` option for the phone and big-screen versions.

### What's wrong

| Problem | Where | Effect |
| --- | --- | --- |
| Colors use Tailwind's `@theme { --color-* }` names, but the `base-nova` components expect shadcn's `:root { --primary }` variables mapped through `@theme inline` | `app/globals.css`, `components/ui/button.tsx` | `var(--secondary)` and `var(--foreground)` are undefined (bug 1) |
| `font-heading` is never defined | `components/ui/card.tsx` | Card titles use the body font, with no way to theme headings |
| Geist is loaded as `--font-geist-sans` but never mapped to `--font-sans` | `app/layout.tsx`, `app/globals.css` | The app renders in the system font while still downloading Geist |
| `--radius-DEFAULT` is a Tailwind v3 name | `app/globals.css` | Does nothing; there's no single radius setting |
| `dark:` styles with no dark colors | `components/ui/*` | Half-dark rendering (see above) |
| No layout components (page wrapper, stack, section) | guest pages | The page wrapper is copied 18 times |
| No Select, Checkbox or Switch components | settings, guests | Native controls are styled by hand in 3 or more places |
| Only 12 responsive classes (`sm:`, `md:`, `lg:`) in the whole app | app-wide | Layouts are designed for one width |
| `components.json` points to a `tailwind.config.js` that doesn't exist | repo root | Stale config for the shadcn CLI |

The `size: 'default' | 'display'` option is handled with `isDisplay ? ... : ...` checks in each component. That works for now, but it should become a `cva` variant or a display context before more big-screen components arrive.

## How ready is it for per-event themes?

The roadmap calls for a full theming pass, with every option set in the DJ event setup pane.

**What already works:** utility classes read `var(--color-*)` at runtime, so overriding those variables on a wrapper element already restyles everything inside it. There are no hard-coded colors to hunt down.

**Blockers:**

1. **Fix the color setup.** Move to shadcn's standard pattern: `:root { --primary: ... }` plus `@theme inline { --color-primary: var(--primary) }`, along with `--radius`, `--font-sans` and `--font-heading`. Then one set of variables drives every component, and a theme is just a set of overrides for those variables.
2. **Share one guest shell (structural).** The guest pages are separate top-level routes (`/event`, `/play`, `/requests`, `/find`, `/display`, `/recap`). Each one loads the event and builds its own `<main>`, so a theme would have to be added in about 8 places. A route group layout can't help, because `[code]` sits below the segment that differs. Options:
   - Restructure to `/e/[code]/(play|requests|find|display)` with one `layout.tsx` that loads the event config once and sets the theme, logo and footer. QR codes are already printed with the current URLs, so every old route needs a permanent redirect.
   - If you'd rather not change URLs, use a `<GuestShell event>` server component that every guest page renders.
3. **Keep theme inputs small.** Have the setup pane collect one or two settings (main color, corner radius, font) and calculate the full set of colors on the server with a contrast check, rather than exposing about 30 color settings.

## Suggested order

1. Fix the color and font setup (unblocks bug 1 and theming).
2. Add a shared guest shell with `w-full` (bugs 2 and 6, and theming).
3. Fix trivia answer buttons (bug 1).
4. Make the DJ tabs scroll and remove the global `overflow-x: hidden` (bug 3).
5. Guest name screen form (bug 5).
6. Settings and guests save flow (bug 4).
