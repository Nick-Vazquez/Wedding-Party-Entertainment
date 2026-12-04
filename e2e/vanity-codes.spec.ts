import { createClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedEvent, seedGuest, teardownEvent } from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

// Codes are unique across the database, so each run needs its own.
const vanity = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 8)}`.toUpperCase()

const field = (page: Page) => page.getByLabel('Join code', { exact: true })
const save = (page: Page) => page.getByRole('button', { name: 'Save join code' })

async function changeCode(page: Page, code: string) {
  await field(page).fill(code)
  await expect(page.getByRole('status')).toHaveText('Available.')
  await save(page).click()
  await expect(page.getByText('Join code saved.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`(${code})`)
}

test('old and new codes both resolve, and a joined guest stays signed in', async ({ page, browser, seededEvent }) => {
  const { eventId, joinCode: oldCode, djEmail, tables } = seededEvent
  const newCode = vanity('SARAH')
  await seedGuest(eventId, 'Returning Rosalind Ashby', tables[0].id)

  const guestContext = await browser.newContext()
  const guest = await guestContext.newPage()
  await guest.goto(`/event/${oldCode}`)
  await guest.getByPlaceholder('Type your name').fill('Returning Rosalind Ashby')
  await guest.getByRole('button', { name: 'Returning Rosalind Ashby', exact: true }).click()
  await expect(guest.getByRole('dialog')).toHaveCount(0)

  // A second device still holding the pre-A4 keys, written under the only code of the time.
  const legacyContext = await browser.newContext()
  const legacy = await legacyContext.newPage()
  await legacy.goto('/')
  await legacy.evaluate((code) => localStorage.setItem(`guestName:${code}`, 'Legacy Lou'), oldCode)

  await loginAsDj(page, djEmail)
  await page.goto(`/dj/${eventId}/settings`)
  await changeCode(page, newCode)

  for (const code of [newCode.toLowerCase(), oldCode]) {
    await guest.goto(`/event/${code}`)
    await expect(guest, 'no redirect').toHaveURL(new RegExp(`/event/${code}$`))
    await expect(guest.getByText(`Code ${newCode}`)).toBeVisible()
    await expect(guest.getByRole('button', { name: 'RR' })).toBeVisible()
    await expect(guest.getByRole('dialog')).toHaveCount(0)
    await expect(guest.getByRole('link', { name: 'Find your table' })).toHaveAttribute('href', `/find/${newCode}`)
  }
  await expect(guest.locator('meta[property="og:image"]')).toHaveAttribute('content', new RegExp(`/api/og/${newCode}\\?`))

  await legacy.goto(`/event/${newCode}`)
  await expect(legacy.getByRole('button', { name: 'LL' })).toBeVisible()
  await expect(legacy.getByRole('dialog')).toHaveCount(0)

  for (const code of [oldCode, newCode]) {
    const snapshot = await (await guest.request.get(`/api/display/${code}`)).json()
    expect(snapshot.event.joinCode).toBe(newCode)
    expect((await guest.request.get(`/api/guests/search?eventCode=${code}&q=Rosalind`)).status()).toBe(200)
  }
  await guest.goto(`/display/${oldCode}`)
  await expect(guest.getByText(newCode, { exact: true })).toBeVisible()

  // Back to an earlier code of this event.
  await page.getByRole('button', { name: `Use ${oldCode} again` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`(${oldCode})`)
  await expect(page.getByRole('button', { name: `Use ${newCode} again` })).toBeVisible()

  await guestContext.close()
  await legacyContext.close()
})

test("another event's codes, old ones included, and blocked words are rejected", async ({ page, seededEvent }) => {
  const other = await seedEvent({ tableCount: 0 })
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const rename = (eventId: string, code: string) => db.from('events').update({ join_code: code }).eq('id', eventId)
    const otherCurrent = vanity('OTHER')
    expect((await rename(other.eventId, otherCurrent)).error).toBeNull()

    await loginAsDj(page, seededEvent.djEmail)
    await page.goto(`/dj/${seededEvent.eventId}/settings`)
    for (const code of [otherCurrent, other.joinCode]) {
      await field(page).fill(code)
      await expect(page.getByRole('status')).toHaveText('That code is taken.')
      await expect(save(page)).toBeDisabled()
    }
    await field(page).fill('ADMIN')
    await expect(page.getByRole('status')).toHaveText("That code isn't allowed.")

    // The database refuses too, whatever the app checks.
    expect((await rename(seededEvent.eventId, other.joinCode)).error?.code).toBe('23505')
    const insert = await db
      .from('events')
      .insert({ name: 'clash', dj_user_id: seededEvent.djUserId, join_code: other.joinCode })
    expect(insert.error?.code).toBe('23505')
    for (let i = 2; i <= 5; i++) expect((await rename(seededEvent.eventId, vanity(`N${i}`))).error).toBeNull()
    expect((await rename(seededEvent.eventId, vanity('N6'))).error?.message).toBe('JOIN_CODE_LIMIT')
    expect((await rename(seededEvent.eventId, seededEvent.joinCode)).error).toBeNull()
  } finally {
    await teardownEvent(other)
  }
})
