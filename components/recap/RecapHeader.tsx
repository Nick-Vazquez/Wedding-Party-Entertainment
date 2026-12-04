import type { EventConfig } from '@/lib/domain/eventConfig'

export function RecapHeader({ event, children }: { event: EventConfig; children?: React.ReactNode }) {
  return (
    <header className="flex flex-col items-center gap-1 text-center">
      {event.logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={event.logoUrl} alt="" className="size-24 rounded object-contain" />
      )}
      <h1 className="text-2xl font-semibold">{event.name}</h1>
      {children}
    </header>
  )
}
