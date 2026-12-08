'use client'

import { useId, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { BoundedList } from './BoundedList'
import { useTier } from './useTier'
import {
  activeSectionKey,
  groupsWithFirst,
  type SectionNavGroupData,
  type SectionNavItemData,
} from './sectionNavModel'

export type SectionNavItem = SectionNavItemData & { icon: LucideIcon }
export type SectionNavGroup = SectionNavGroupData<SectionNavItem>

const DOT_TEXT = 'has updates'

function itemName(item: SectionNavItem) {
  return item.dot ? `${item.label} (${DOT_TEXT})` : item.label
}

function Dot({ item, className }: { item: SectionNavItem; className?: string }) {
  return (
    <span
      data-testid={`${item.key}-dot`}
      aria-hidden="true"
      className={cn('inline-block size-1.5 shrink-0 rounded-full bg-foreground', className)}
    />
  )
}

// S6 + S11 + S12: the grouped section nav as a shell around the page.
// - Wide (xl): labelled sidebar with group headings.
// - Desktop (lg): the same sidebar as an icon rail; each icon has a tooltip and an aria-label.
// - Phone: a trigger naming the current section ("Live ▾") opens a left drawer with the
//   groups, `currentGroup` first and expanded.
// The sidebar/trigger switch is CSS only, so the server HTML is right at every width (S8).
export function SectionNav({
  groups,
  currentGroup,
  header,
  children,
  label = 'Sections',
}: {
  groups: SectionNavGroup[]
  // Label of the group for the current phase: first and expanded in the phone drawer.
  currentGroup?: string
  header?: ReactNode
  children: ReactNode
  label?: string
}) {
  const pathname = usePathname()
  const activeKey = activeSectionKey(groups, pathname)

  return (
    <div className="flex gap-6">
      <Sidebar groups={groups} activeKey={activeKey} label={label} />
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {header}
        <PhoneTrigger groups={groups} activeKey={activeKey} currentGroup={currentGroup} label={label} />
        {children}
      </div>
    </div>
  )
}

function Sidebar({ groups, activeKey, label }: { groups: SectionNavGroup[]; activeKey: string | null; label: string }) {
  // Tooltips only where the labels are hidden. Server and first render see 'phone' (S8),
  // which only means the tooltips switch on a frame late.
  const iconOnly = useTier() === 'desktop'

  return (
    <TooltipProvider>
      <nav
        aria-label={label}
        className="sticky top-4 hidden max-h-[calc(100dvh-2rem)] w-12 shrink-0 flex-col gap-3 self-start overflow-y-auto lg:flex xl:w-52"
      >
        {groups.map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5 border-t pt-3 first:border-t-0 first:pt-0 xl:border-t-0 xl:pt-0">
            <h2 className="sr-only px-2 pb-1 text-xs font-medium text-muted-foreground xl:not-sr-only">{group.label}</h2>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                const active = item.key === activeKey
                const link = (
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    aria-label={itemName(item)}
                    className="relative flex h-10 items-center justify-center gap-3 rounded-lg px-2 text-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-foreground xl:justify-start"
                  />
                )
                return (
                  <li key={item.key}>
                    <Tooltip disabled={!iconOnly}>
                      <TooltipTrigger render={link}>
                        <Icon aria-hidden="true" className="size-5 shrink-0 xl:size-4" />
                        <span className="sr-only xl:not-sr-only xl:truncate">{item.label}</span>
                        {item.dot && <Dot item={item} className="absolute top-2 right-2 xl:static xl:ml-auto" />}
                      </TooltipTrigger>
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
    </TooltipProvider>
  )
}

function PhoneTrigger({
  groups,
  activeKey,
  currentGroup,
  label,
}: {
  groups: SectionNavGroup[]
  activeKey: string | null
  currentGroup?: string
  label: string
}) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const baseId = useId()

  const items = groups.flatMap((g) => g.items)
  const active = items.find((i) => i.key === activeKey)
  const activeGroup = groups.find((g) => g.items.some((i) => i.key === activeKey))?.label
  // The trigger carries a dot when another section has one, so it isn't hidden in the drawer.
  const otherDot = items.some((i) => i.dot && i.key !== activeKey)
  const ordered = groupsWithFirst(groups, currentGroup ?? activeGroup)

  function onOpenChange(next: boolean) {
    // Each open starts from the phase group and the current section's group, expanded.
    if (next) setExpanded(new Set([currentGroup, activeGroup].filter((g): g is string => !!g)))
    setOpen(next)
  }

  function toggle(group: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(group)) next.delete(group)
      else next.add(group)
      return next
    })
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} swipeDirection="left">
      <DrawerTrigger
        data-testid="section-nav-trigger"
        className={cn(buttonVariants({ variant: 'outline' }), 'h-11 self-start px-3 text-base lg:hidden')}
      >
        {active ? (active.standaloneLabel ?? active.label) : label}
        <span className="sr-only">, switch section</span>
        {otherDot && <span aria-hidden="true" className="size-1.5 rounded-full bg-foreground" />}
        <ChevronDown aria-hidden="true" />
      </DrawerTrigger>
      <DrawerContent side="left" className="gap-2">
        <DrawerTitle className="px-4 pt-4">{label}</DrawerTitle>
        <BoundedList aria-label={`${label} list`} className="min-h-0 flex-1" maxHeightClassName="min-h-0 flex-1 px-2 pb-4">
          <nav aria-label={label} className="flex flex-col gap-1">
            {ordered.map((group, index) => {
              const isOpen = expanded.has(group.label)
              const listId = `${baseId}-${index}`
              const hiddenDot = !isOpen && group.items.some((i) => i.dot)
              return (
                <div key={group.label} className="flex flex-col">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={listId}
                    onClick={() => toggle(group.label)}
                    className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {group.label}
                    {hiddenDot && <span aria-hidden="true" className="size-1.5 rounded-full bg-foreground" />}
                    <ChevronDown aria-hidden="true" className={cn('ml-auto size-4 transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  <ul id={listId} hidden={!isOpen} className="flex flex-col gap-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon
                      return (
                        <li key={item.key}>
                          <Link
                            href={item.href}
                            aria-current={item.key === activeKey ? 'page' : undefined}
                            onClick={() => setOpen(false)}
                            className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-base outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-muted aria-[current=page]:font-medium"
                          >
                            <Icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                            {item.label}
                            {item.dot && (
                              <>
                                <span className="sr-only"> ({DOT_TEXT})</span>
                                <Dot item={item} className="ml-auto" />
                              </>
                            )}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
          </nav>
        </BoundedList>
      </DrawerContent>
    </Drawer>
  )
}
