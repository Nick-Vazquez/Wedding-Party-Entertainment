'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function DjEventTabNav({
  tabs,
}: {
  tabs: { key: string; label: string; href: string; dot?: boolean }[]
}) {
  const pathname = usePathname()
  const active = tabs.find((t) => pathname.startsWith(t.href))?.key ?? tabs[0]?.key
  const listRef = useRef<HTMLDivElement>(null)

  // On a narrow screen the list scrolls sideways; keep the current tab in view.
  useEffect(() => {
    listRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  return (
    <Tabs value={active}>
      <TabsList ref={listRef} className="max-w-full justify-start overflow-x-auto [scrollbar-width:none] group-data-horizontal/tabs:h-10">
        {tabs.map((t) => (
          <TabsTrigger
            key={t.key}
            value={t.key}
            className="flex-none px-2.5"
            render={
              <Link href={t.href}>
                {t.label}
                {t.dot && <span data-testid={`${t.key}-dot`} aria-hidden="true" className="ml-1.5 inline-block size-1.5 rounded-full bg-foreground" />}
              </Link>
            }
          />
        ))}
      </TabsList>
    </Tabs>
  )
}
