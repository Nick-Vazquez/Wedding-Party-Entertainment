'use client'

import { useRef, useState, type ReactElement, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogPopup,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { ActionForm, SubmitButton, type ActionResult } from '@/components/ActionForm'

type BaseProps = {
  /** Names the object: "Delete Table 4?" */
  title: ReactNode
  /** S14: the side effects, with counts. Say so explicitly when nothing else is affected. */
  consequence: ReactNode
  /** Repeats the verb: "Delete table". Never "OK". */
  confirmLabel: string
  pendingLabel?: string
  /** The element that opens the dialog, e.g. <Button variant="outline">Remove</Button>. */
  trigger: ReactElement
}

type CallbackProps = BaseProps & {
  onConfirm: () => void | Promise<void>
  formAction?: never
  fields?: never
}

type FormProps = BaseProps & {
  /** Server action. Expected failures return { error } and show inside the dialog. */
  formAction: (formData: FormData) => Promise<ActionResult>
  /** Hidden inputs posted with the action. */
  fields?: Record<string, string>
  onConfirm?: never
}

export type ConfirmDestructiveProps = CallbackProps | FormProps

// S14: a destructive action confirms in a modal that states what else happens.
// Cancel takes the initial focus, so Enter never confirms by accident.
export function ConfirmDestructive(props: ConfirmDestructiveProps) {
  const { title, consequence, confirmLabel, pendingLabel = 'Working…', trigger } = props
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  const { formAction } = props
  const closingAction =
    formAction &&
    (async (formData: FormData): Promise<ActionResult> => {
      const result = await formAction(formData)
      if (!result?.error) setOpen(false)
      return result
    })

  const cancel = (
    <AlertDialogClose ref={cancelRef} render={<Button type="button" variant="outline" />}>
      Cancel
    </AlertDialogClose>
  )

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={trigger} />
      <AlertDialogPortal>
        <AlertDialogBackdrop className="z-50" />
        <AlertDialogPopup initialFocus={cancelRef} className="z-50 flex max-w-[calc(100%-2rem)] flex-col gap-2 sm:max-w-sm">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription render={<div />}>{consequence}</AlertDialogDescription>
          {closingAction ? (
            <ActionForm action={closingAction} className="mt-2 flex flex-wrap justify-end gap-2">
              {Object.entries(props.fields ?? {}).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              {cancel}
              <SubmitButton variant="destructive" pendingText={pendingLabel}>
                {confirmLabel}
              </SubmitButton>
            </ActionForm>
          ) : (
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              {cancel}
              <Button
                type="button"
                variant="destructive"
                disabled={pending}
                aria-busy={pending}
                onClick={async () => {
                  setPending(true)
                  try {
                    await props.onConfirm?.()
                    setOpen(false)
                  } finally {
                    setPending(false)
                  }
                }}
              >
                {pending ? pendingLabel : confirmLabel}
              </Button>
            </div>
          )}
        </AlertDialogPopup>
      </AlertDialogPortal>
    </AlertDialog>
  )
}
