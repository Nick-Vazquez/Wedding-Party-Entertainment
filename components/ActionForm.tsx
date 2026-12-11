'use client'

import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// What a server action passed to ActionForm returns. Return `error` for expected
// failures: a thrown error's message is hidden in production builds.
export type ActionResult = { error?: string; message?: string } | void

type Feedback = { ok: boolean; text: string } | null

// A form whose server action reports back inline instead of redirecting. A redirect
// re-renders the page and wipes unsaved edits in every other form on it; the action
// should call refresh() or revalidatePath() so the page picks up the saved data.
export function ActionForm({
  action,
  successMessage = 'Saved.',
  className,
  children,
  ...props
}: Omit<React.ComponentProps<'form'>, 'action'> & {
  action: (formData: FormData) => Promise<ActionResult>
  successMessage?: string
}) {
  const [feedback, formAction] = useActionState(async (_previous: Feedback, formData: FormData): Promise<Feedback> => {
    const result = await action(formData)
    return result?.error ? { ok: false, text: result.error } : { ok: true, text: result?.message ?? successMessage }
  }, null)

  return (
    <form action={formAction} className={className} {...props}>
      {children}
      {feedback && (
        <p
          role={feedback.ok ? 'status' : 'alert'}
          className={cn('basis-full text-sm', feedback.ok ? 'text-muted-foreground' : 'text-destructive')}
        >
          {feedback.text}
        </p>
      )}
    </form>
  )
}

export function SubmitButton({
  children,
  pendingText = 'Saving…',
  busy = false,
  disabled,
  ...props
}: React.ComponentProps<typeof Button> & { pendingText?: string; busy?: boolean }) {
  const { pending: formPending } = useFormStatus()
  // `busy` lets a caller cover time the form status doesn't (e.g. work before dispatch).
  const pending = formPending || busy
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending ? pendingText : children}
    </Button>
  )
}
