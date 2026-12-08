'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { activeSectionKey } from './sectionNavModel'
import { ScrollStrip } from './ScrollStrip'

export type SubTabItem = { key: string; label: string; href: string; dot?: boolean }

// S7: a sub-tab is navigation state, so each one is a URL and a plain <Link> (one
// history entry per tab, Back works). S13: the strip scrolls sideways on narrow
// screens with an edge fade where tabs continue.
export function SubTabs({ items, label }: { items: SubTabItem[]; label: string }) {
  const pathname = usePathname()
  const active = activeSectionKey([{ label, items }], pathname)

  return (
    <nav aria-label={label} className="border-b">
      <ScrollStrip>
        <ul className="flex w-max gap-1">
          {items.map((item) => {
            const current = item.key === active
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={current ? 'page' : undefined}
                  className={cn(
                    '-mb-px flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap transition-colors lg:min-h-9',
                    current
                      ? 'border-foreground font-medium text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  )}
                >
                  {item.label}
                  {item.dot && (
                    <span className="size-1.5 rounded-full bg-primary" aria-label="(has changes)" role="img" />
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      </ScrollStrip>
    </nav>
  )
}
