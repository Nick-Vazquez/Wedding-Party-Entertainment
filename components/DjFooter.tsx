import type { DjFooter as DjFooterData } from '@/lib/domain/djProfile'

// `display` is for the big screens: pinned to the bottom, and never a link.
export function DjFooter({
  footer,
  variant = 'guest',
}: {
  footer: DjFooterData | null
  variant?: 'guest' | 'display'
}) {
  if (!footer) return null
  const display = variant === 'display'
  const href = display ? null : footer.href

  const content = (
    <>
      {footer.logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={footer.logoUrl} alt="" className={display ? 'h-8 max-w-32 object-contain' : 'h-6 max-w-24 object-contain'} />
      )}
      <span className="truncate">
        Music by {footer.name}
        {href && ' →'}
      </span>
    </>
  )

  return (
    <footer
      className={
        display
          ? // h-12 matches the displays' p-12, so it never covers their content.
            'fixed inset-x-0 bottom-0 flex h-12 items-center justify-end gap-3 bg-background px-12 text-xl text-muted-foreground'
          : 'mx-auto flex max-w-lg justify-center p-4 text-sm text-muted-foreground'
      }
    >
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-2 hover:underline">
          {content}
        </a>
      ) : (
        <div className="flex min-w-0 items-center gap-2">{content}</div>
      )}
    </footer>
  )
}
