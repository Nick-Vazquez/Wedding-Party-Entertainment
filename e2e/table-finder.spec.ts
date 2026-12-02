import { createClient } from '@supabase/supabase-js'
import { test, expect } from './helpers/fixtures'
import { seedGuest } from './helpers/seed'

// Local, one-off primitive: deletes a guest row directly so the stale-cache
// self-heal test can simulate "guest removed/reassigned after the device
// cached it" without adding a shared deleteGuest export to helpers/seed.ts.
// Mirrors seed.ts's own serviceClient() construction (same env vars), kept
// local since it's only needed by this one spec.
function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL')
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY')
  return createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function deleteGuest(guestId: string): Promise<void> {
  const supabase = serviceClient()
  const { error } = await supabase.from('guests').delete().eq('id', guestId)
  if (error) throw error
}

test('search finds a seated guest, picking shows their table', async ({ page, seededEvent }) => {
  const table = seededEvent.tables[0]
  await seedGuest(seededEvent.eventId, 'Jonathan Alexander Whitmore', table.id)

  await page.goto(`/find/${seededEvent.joinCode}`)
  await page.getByPlaceholder('Type your name').fill('Jonathan Alexander Whit')

  const resultButton = page.getByRole('button', { name: new RegExp(`Jonathan Alexander Whitmore — ${table.label}`) })
  await expect(resultButton).toBeVisible()
  await resultButton.click()

  await expect(page.getByRole('heading', { name: 'Jonathan Alexander Whitmore' })).toBeVisible()
  await expect(page.getByText(`Table: ${table.label}`)).toBeVisible()
})

test('reload persists the cached guest straight to the table-label view', async ({ page, seededEvent }) => {
  const table = seededEvent.tables[1]
  await seedGuest(seededEvent.eventId, 'Persistent Priya Natarajan', table.id)

  await page.goto(`/find/${seededEvent.joinCode}`)
  await page.getByPlaceholder('Type your name').fill('Persistent Priya Natarajan')
  await page.getByRole('button', { name: new RegExp(`Persistent Priya Natarajan — ${table.label}`) }).click()
  await expect(page.getByRole('heading', { name: 'Persistent Priya Natarajan' })).toBeVisible()

  await page.reload()

  // Straight to the table-label view: no search input, no "Find your table"
  // heading flash that a from-scratch load would show.
  await expect(page.getByRole('heading', { name: 'Persistent Priya Natarajan' })).toBeVisible()
  await expect(page.getByText(`Table: ${table.label}`)).toBeVisible()
  await expect(page.getByPlaceholder('Type your name')).not.toBeVisible()
})

test('stale cached guest self-heals back to search after the row is deleted', async ({ page, seededEvent }) => {
  const table = seededEvent.tables[0]
  const guest = await seedGuest(seededEvent.eventId, 'Soon Gone Fernandez', table.id)

  await page.goto(`/find/${seededEvent.joinCode}`)
  await page.getByPlaceholder('Type your name').fill('Soon Gone Fernandez')
  await page.getByRole('button', { name: new RegExp(`Soon Gone Fernandez — ${table.label}`) }).click()
  await expect(page.getByRole('heading', { name: 'Soon Gone Fernandez' })).toBeVisible()

  await deleteGuest(guest.id)
  await page.reload()

  // The stale-check 404 purges localStorage and drops the user back to the
  // search UI rather than erroring or getting stuck on "Loading...".
  await expect(page.getByRole('heading', { name: 'Find your table' })).toBeVisible()
  await expect(page.getByPlaceholder('Type your name')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Soon Gone Fernandez' })).not.toBeVisible()
})

test('searching a name with no match shows the no-match empty state', async ({ page, seededEvent }) => {
  await page.goto(`/find/${seededEvent.joinCode}`)
  await page.getByPlaceholder('Type your name').fill('Zzqxvwblorptonium Nonexistent')

  await expect(page.getByText('No match, try again.')).toBeVisible()
  await expect(page.getByText("Couldn't reach the server, try again.")).not.toBeVisible()
})

test('guest with no table assigned yet shows the not-seated state', async ({ page, seededEvent }) => {
  await seedGuest(seededEvent.eventId, 'Unassigned Ulysses Montgomery', null)

  await page.goto(`/find/${seededEvent.joinCode}`)
  await page.getByPlaceholder('Type your name').fill('Unassigned Ulysses Montgomery')

  const resultButton = page.getByRole('button', { name: /Unassigned Ulysses Montgomery — unassigned/ })
  await expect(resultButton).toBeVisible()
  await resultButton.click()

  await expect(page.getByRole('heading', { name: 'Unassigned Ulysses Montgomery' })).toBeVisible()
  await expect(page.getByText('No table assigned yet.')).toBeVisible()
  await expect(page.getByText(/^Table: /)).not.toBeVisible()
})
