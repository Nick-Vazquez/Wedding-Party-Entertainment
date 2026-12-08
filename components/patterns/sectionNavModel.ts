export type SectionNavItemData = {
  key: string
  label: string
  href: string
  // The label when it stands alone (the phone trigger), if it differs: "Event details" for "Details".
  standaloneLabel?: string
  dot?: boolean
}

export type SectionNavGroupData<Item extends SectionNavItemData = SectionNavItemData> = {
  label: string
  items: Item[]
}

// The item whose href is the longest prefix of the path, on a segment boundary, so
// `/x/guests?guest=1` and `/x/guests/sub` both match Guests and `/x/guestsy` doesn't.
export function activeSectionKey(groups: SectionNavGroupData[], pathname: string): string | null {
  let best: SectionNavItemData | null = null
  for (const item of groups.flatMap((g) => g.items)) {
    const matches = pathname === item.href || pathname.startsWith(`${item.href}/`)
    if (matches && (!best || item.href.length > best.href.length)) best = item
  }
  return best?.key ?? null
}

// The phone drawer lists the current phase's group first; the rest keep their order.
export function groupsWithFirst<G extends SectionNavGroupData>(groups: G[], firstLabel: string | undefined): G[] {
  const first = groups.find((g) => g.label === firstLabel)
  return first ? [first, ...groups.filter((g) => g !== first)] : groups
}
