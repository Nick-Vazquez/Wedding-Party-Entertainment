import Link from 'next/link'
import { redirect } from 'next/navigation'
import { isUuid } from '@/lib/auth/djEventApi'
import { createClient } from '@/lib/supabase/serverClient'
import { getDjProfile, saveDjProfile } from '@/lib/db/djProfiles'
import { listTemplates, renameTemplate, deleteTemplate } from '@/lib/db/planningTemplates'
import { parseTemplates, type TemplateKind } from '@/lib/domain/planningTemplates'
import { z } from 'zod'
import { uploadEventLogo } from '@/lib/storage/eventLogos'
import { parseBookingUrl, parseInstagramHandle } from '@/lib/domain/djProfile'
import { formFields, MIN_PASSWORD_LENGTH, setPasswordSchema } from '@/lib/domain/authForms'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'

export const instant = false

const MAX_LOGO_BYTES = 4 * 1024 * 1024

const errors: Record<string, string> = {
  templateNotFound: 'That template no longer exists. Nothing was changed.',
  templateName: 'Template names must be 1 to 80 characters. Nothing was saved.',
  url: 'Booking URL must start with http:// or https://. Nothing was saved.',
  password: `Passwords must be ${MIN_PASSWORD_LENGTH} to 72 characters and match. Nothing was saved.`,
  passwordRejected: 'That password was rejected. It may be too common or too weak. Nothing was saved.',
  handle: 'Instagram handle can only use letters, numbers, periods and underscores (30 max). Nothing was saved.',
}

async function requireDjUserId() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/dj/login')
  return data.user.id
}

async function saveProfileAction(formData: FormData) {
  'use server'
  const userId = await requireDjUserId()
  const bookingUrl = parseBookingUrl(String(formData.get('bookingUrl') ?? ''))
  if (bookingUrl === undefined) redirect('/dj/account?error=url')
  const instagramHandle = parseInstagramHandle(String(formData.get('instagramHandle') ?? ''))
  if (instagramHandle === undefined) redirect('/dj/account?error=handle')
  const businessName = String(formData.get('businessName') ?? '').trim() || null

  await saveDjProfile(userId, { businessName, bookingUrl, instagramHandle })
  redirect('/dj/account?saved=profile')
}

async function uploadLogoAction(formData: FormData) {
  'use server'
  const userId = await requireDjUserId()
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) {
    throw new Error('Please choose a logo image to upload.')
  }
  if (file.size > MAX_LOGO_BYTES) {
    throw new Error('Logo image is too large (max 4MB).')
  }
  await saveDjProfile(userId, { logoUrl: await uploadEventLogo(file, userId) })
  redirect('/dj/account?saved=logo')
}

async function setPasswordAction(formData: FormData) {
  'use server'
  await requireDjUserId()
  const parsed = setPasswordSchema.safeParse(formFields(formData, ['password', 'confirm']))
  if (!parsed.success) redirect('/dj/account?error=password')
  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  // Reusing the current password also errors (same_password); the generic message covers it.
  if (error) redirect('/dj/account?error=passwordRejected')
  redirect('/dj/account?saved=password')
}

const templateKinds: { kind: TemplateKind; label: string }[] = [
  { kind: 'run_of_show', label: 'Run of show' },
  { kind: 'questionnaire', label: 'Questionnaire' },
]

async function renameTemplateAction(formData: FormData) {
  'use server'
  await requireDjUserId()
  const name = String(formData.get('name') ?? '').trim()
  if (name.length < 1 || name.length > 80) redirect('/dj/account?error=templateName')
  const id = String(formData.get('id') ?? '')
  if (!isUuid(id)) redirect('/dj/account?error=templateNotFound')
  if (!(await renameTemplate(id, name))) redirect('/dj/account?error=templateNotFound')
  redirect('/dj/account?saved=template')
}

async function deleteTemplateAction(formData: FormData) {
  'use server'
  await requireDjUserId()
  const id = String(formData.get('id') ?? '')
  if (!isUuid(id)) redirect('/dj/account?error=templateNotFound')
  if (!(await deleteTemplate(id))) redirect('/dj/account?error=templateNotFound')
  redirect('/dj/account?saved=templateDeleted')
}

const savedMessages: Record<string, string> = {
  logo: 'Logo saved.',
  password: 'Password saved. You can now sign in with it.',
  template: 'Template renamed.',
  templateDeleted: 'Template deleted.',
}

export default async function DjAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; confirmDelete?: string }>
}) {
  const userId = await requireDjUserId()
  const profile = await getDjProfile(userId)
  const { saved, error, confirmDelete } = await searchParams
  // Names only: rename/delete must work even if a body no longer parses.
  const templateGroups = await Promise.all(
    templateKinds.map(async ({ kind, label }) => ({
      kind,
      label,
      templates: parseTemplates(await listTemplates(kind), kind, z.unknown()),
    }))
  )
  const hasTemplates = templateGroups.some((g) => g.templates.length > 0)

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <Link href="/dj" className="text-sm text-muted-foreground hover:underline">
        ← Back to events
      </Link>
      <h1 className="text-xl font-semibold">Business profile</h1>
      <p className="text-sm text-muted-foreground">
        Guests see &quot;Music by your business&quot; on every event. It links to your booking page, or to
        Instagram if you have none.
      </p>
      {saved && (
        <Alert>
          <AlertDescription>{savedMessages[saved] ?? 'Profile saved.'}</AlertDescription>
        </Alert>
      )}
      {error && errors[error] && (
        <Alert variant="destructive">
          <AlertDescription>{errors[error]}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={saveProfileAction} className="flex flex-col gap-3">
            <Label className="flex flex-col items-start gap-1">
              Business name
              <Input name="businessName" defaultValue={profile?.businessName ?? ''} />
            </Label>
            <Label className="flex flex-col items-start gap-1">
              Booking URL
              <Input type="url" name="bookingUrl" defaultValue={profile?.bookingUrl ?? ''} placeholder="https://" />
            </Label>
            <Label className="flex flex-col items-start gap-1">
              Instagram handle
              <Input name="instagramHandle" defaultValue={profile?.instagramHandle ?? ''} placeholder="yourhandle" />
            </Label>
            <Button type="submit" className="self-start">Save</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Logo</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {profile?.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.logoUrl} alt="Business logo" width={80} />
          )}
          <form action={uploadLogoAction} className="flex items-center gap-2">
            <Input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="h-auto" />
            <Button type="submit" variant="outline">Upload logo</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Supabase doesn't expose whether a password is set, so this card always reads "set or change". */}
          <form action={setPasswordAction} className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Optional. Set a password to sign in without waiting for an email code. Forgot it? Sign in with a code
              and set a new one here.
            </p>
            <Label className="flex flex-col items-start gap-1">
              New password
              <Input type="password" name="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} maxLength={72} required />
            </Label>
            <Label className="flex flex-col items-start gap-1">
              Confirm password
              <Input type="password" name="confirm" autoComplete="new-password" required />
            </Label>
            <Button type="submit" className="self-start">Save password</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Templates</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {!hasTemplates && <p className="text-sm text-muted-foreground">No saved templates yet</p>}
          {templateGroups
            .filter((g) => g.templates.length > 0)
            .map((g) => (
              <section key={g.kind} aria-label={g.label} className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">{g.label}</h3>
                {g.templates.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center gap-2">
                    <form action={renameTemplateAction} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={t.id ?? ''} />
                      <Input name="name" defaultValue={t.name} aria-label="Template name" maxLength={80} required />
                      <Button type="submit" variant="outline">Rename</Button>
                    </form>
                    {confirmDelete === t.id ? (
                      <form action={deleteTemplateAction} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={t.id ?? ''} />
                        <span className="text-sm">Delete this template?</span>
                        <Button type="submit" variant="destructive">Confirm delete</Button>
                        <Link href="/dj/account" className="text-sm text-muted-foreground hover:underline">
                          Cancel
                        </Link>
                      </form>
                    ) : (
                      <Link
                        href={`/dj/account?confirmDelete=${t.id}`}
                        className="text-sm text-muted-foreground hover:underline"
                      >
                        Delete
                      </Link>
                    )}
                  </div>
                ))}
              </section>
            ))}
        </CardContent>
      </Card>
    </main>
  )
}
