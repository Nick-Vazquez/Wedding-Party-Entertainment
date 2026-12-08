import { cn } from '@/lib/utils'

// The one wrapper for guest-facing pages. w-full matters: body is a flex column, and
// mx-auto alone would size <main> to its content instead of the screen.
export function GuestPage({ className, ...props }: React.ComponentProps<'main'>) {
  return <main className={cn('mx-auto flex w-full max-w-lg flex-col gap-4 p-4', className)} {...props} />
}
