import { PRODUCT_NAME } from '@/lib/brand'

export function HomeHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
        <a href="#top" className="flex items-center gap-2.5">
          <span aria-hidden className="size-2 rounded-full bg-primary shadow-[0_0_12px_2px] shadow-primary/70" />
          <span className="font-display text-lg tracking-tight">{PRODUCT_NAME}</span>
        </a>
        <a
          href="#waitlist"
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Join the waitlist
        </a>
      </div>
    </header>
  )
}
