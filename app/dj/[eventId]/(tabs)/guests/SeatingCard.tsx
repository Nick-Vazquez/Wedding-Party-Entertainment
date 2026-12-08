'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ActionForm, type ActionResult } from '@/components/ActionForm'

// S9: the go-live switch for seating sits with the tables and guests it publishes.
// A switch saves as soon as it flips; there's no separate Save.
export function SeatingCard({
  published,
  action,
}: {
  published: boolean
  action: (formData: FormData) => Promise<ActionResult>
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Seating</CardTitle>
      </CardHeader>
      <CardContent>
        <ActionForm action={action} successMessage="Saved." className="flex flex-col gap-1">
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium lg:min-h-8">
            <input
              type="checkbox"
              role="switch"
              name="seatingPublished"
              defaultChecked={published}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className="relative h-6 w-10 shrink-0 rounded-full bg-input transition-colors peer-checked:bg-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-background after:shadow after:transition-transform peer-checked:after:translate-x-4"
            />
            Seating published
          </label>
          <p className="text-sm text-muted-foreground">
            {published ? 'Guests can look up their table in the table finder.' : 'The table finder says seating isn’t published yet.'}
          </p>
        </ActionForm>
      </CardContent>
    </Card>
  )
}
