'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function DjEventTabNav({
  tabs,
}: {
  tabs: { key: string; label: string; href: string }[]
}) {
  const pathname = usePathname()
  const active = tabs.find((t) => pathname.startsWith(t.href))?.key ?? tabs[0]?.key

  return (
    <Tabs value={active}>
      <TabsList>
        {tabs.map((t) => (
          <TabsTrigger key={t.key} value={t.key} render={<Link href={t.href}>{t.label}</Link>} />
        ))}
      </TabsList>
    </Tabs>
  )
}
