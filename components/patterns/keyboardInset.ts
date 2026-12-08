// How much of the layout viewport's bottom is hidden behind the on-screen keyboard.
// iOS doesn't resize the layout viewport for the keyboard, so `position: fixed;
// bottom: 0` lands under it; only the visual viewport shrinks.
export function keyboardInset(innerHeight: number, visualHeight: number, visualOffsetTop: number): number {
  return Math.max(0, Math.round(innerHeight - visualHeight - visualOffsetTop))
}
