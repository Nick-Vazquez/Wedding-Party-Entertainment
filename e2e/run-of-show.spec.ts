import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { loginAsDj } from './helpers/djLogin'
import { seedEvent, teardownEvent, seedRunOfShowItem, runOfShowRows, updateSeededEvent } from './helpers/seed'
import { zonedToUtc } from '../lib/domain/eventTime'

const TZ = 'America/Chicago'

function rows(page: Page) {
  return page.getByRole('list', { name: 'Run of show items' }).locator(':scope > li')
}
const row = (page: Page, title: string) => rows(page).filter({ hasText: title }).first()

async function blurByHeading(page: Page) {
  await page.getByRole('heading', { name: 'Run of show' }).click()
}

// dnd-kit KeyboardSensor; gating mirrors e2e/planning-songs.spec.ts.
async function keyboardMoveUp(page: Page, title: string, above: string) {
  const handle = row(page, title).getByRole('button', { name: `Reorder ${title}` })
  await handle.focus()
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await page.keyboard.press('ArrowUp')
  await expect(row(page, above)).toHaveAttribute('style', /translate3d\(0px, [1-9][\d.]*px/)
  await page.keyboard.press('Space')
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true')
}

test('run of show editor: template, times, shift, people, reorder, moments, duplicate', async ({ page, seededEvent }) => {
  await updateSeededEvent(seededEvent.eventId, { starts_at: zonedToUtc('2030-06-15', '17:00', TZ), timezone: TZ })
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning`)

  await page.getByRole('region', { name: 'Start a run of show' }).getByRole('button', { name: 'Standard wedding' }).click()
  await expect(rows(page)).toHaveCount(13)
  await expect(row(page, 'Cocktail hour')).toContainText('5:00 PM')
  await expect(row(page, 'Grand entrance')).toContainText('6:00 PM')
  await expect(row(page, 'Dinner')).toContainText('6:20 PM')

  // Time edit with shift on: following unpinned items move, pinned Dinner does not.
  await row(page, 'Cocktail hour').getByRole('button', { name: 'Edit Cocktail hour' }).click()
  await page.getByLabel('Time', { exact: true }).fill('17:15')
  await expect(page.getByLabel('Shift the items after this')).toBeChecked()
  const shift = page.waitForResponse((r) => r.url().endsWith('/run-of-show/shift') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Apply time' }).click()
  expect((await shift).ok()).toBe(true)
  await expect(row(page, 'Cocktail hour')).toContainText('5:15 PM')
  await expect(row(page, 'Grand entrance')).toContainText('6:15 PM')
  await expect(row(page, 'Dinner')).toContainText('6:20 PM')

  // Person on Grand entrance.
  await row(page, 'Grand entrance').getByRole('button', { name: 'Edit Grand entrance' }).click()
  const editor = page.getByRole('group', { name: 'Edit Grand entrance' })
  await editor.getByRole('button', { name: 'Add person' }).click()
  const person = editor.getByRole('group', { name: 'Person 1' })
  await person.getByLabel('Name').fill('Priya Raman')
  await person.getByLabel('Phonetic').fill('PREE-yuh RAH-mun')
  const savePerson = page.waitForResponse((r) => r.url().includes('/run-of-show/') && r.request().method() === 'PATCH')
  await blurByHeading(page)
  expect((await savePerson).ok()).toBe(true)

  // Toasts above Dinner persists across reload, along with the person.
  const reorder = page.waitForResponse((r) => r.url().endsWith('/reorder') && r.request().method() === 'PATCH')
  await keyboardMoveUp(page, 'Toasts', 'Dinner')
  expect((await reorder).ok()).toBe(true)
  await page.reload()
  const titles = await rows(page).locator('button[aria-expanded]').evaluateAll((els) =>
    els.map((e) => e.getAttribute('aria-label')?.replace(/^Edit /, ''))
  )
  expect(titles.indexOf('Toasts')).toBe(titles.indexOf('Dinner') - 1)
  await row(page, 'Grand entrance').getByRole('button', { name: 'Edit Grand entrance' }).click()
  const person2 = page.getByRole('group', { name: 'Edit Grand entrance' }).getByRole('group', { name: 'Person 1' })
  await expect(person2.getByLabel('Name')).toHaveValue('Priya Raman')
  await expect(person2.getByLabel('Phonetic')).toHaveValue('PREE-yuh RAH-mun')

  // Applying again asks before replacing.
  await page.getByRole('button', { name: 'Apply template' }).click()
  await page.getByRole('button', { name: 'Standard wedding' }).first().click()
  await expect(page.getByText('Replace the current run of show?')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(rows(page)).toHaveCount(13)

  // Add moment: Hora is offered once.
  await page.getByRole('button', { name: 'Add moment' }).click()
  await page.getByRole('button', { name: 'Hora' }).click()
  await expect(rows(page)).toHaveCount(14)
  await page.getByRole('button', { name: 'Add moment' }).click()
  await expect(page.getByRole('list', { name: 'Moments' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Moments' }).getByRole('button', { name: 'Hora' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Custom moment' })).toBeVisible()

  // Duplicate the original First dance twice; copies carry no moment key.
  // The editor (S5) holds the item actions; the row is read-only (S4).
  const original = row(page, 'First dance')
  await original.getByRole('button', { name: 'Edit First dance' }).click()
  await page.getByRole('button', { name: 'Duplicate' }).click()
  await expect(rows(page)).toHaveCount(15)
  await original.getByRole('button', { name: 'Edit First dance' }).click()
  await page.getByRole('button', { name: 'Duplicate' }).click()
  await expect(rows(page)).toHaveCount(16)
  await expect(rows(page).filter({ hasText: 'First dance' })).toHaveCount(3)
  const stored = await runOfShowRows(seededEvent.eventId)
  const firstDances = stored.filter((r) => r.title === 'First dance')
  expect(firstDances.map((r) => r.moment_key)).toEqual(['first_dance', null, null])
})

test('run of show: add below lands directly under the row; quick vendor toggles both persist', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning`)
  await page.getByRole('region', { name: 'Start a run of show' }).getByRole('button', { name: 'Standard wedding' }).click()
  await expect(rows(page)).toHaveCount(13)

  await row(page, 'Cocktail hour').getByRole('button', { name: 'Edit Cocktail hour' }).click()
  await page.getByRole('button', { name: 'Add below' }).click()
  await page.getByRole('list', { name: 'Add below' }).getByRole('button', { name: 'Custom moment' }).click()
  await expect(rows(page)).toHaveCount(14)
  await expect(rows(page).nth(1)).toContainText('New moment')
  await expect(rows(page).nth(0)).toContainText('Cocktail hour')
  await expect(rows(page).nth(2)).toContainText('Grand entrance')

  // Welcome has no vendors; two immediate clicks must both stick.
  await row(page, 'Welcome').getByRole('button', { name: 'Edit Welcome' }).click()
  const editor = page.getByRole('group', { name: 'Edit Welcome / blessing' })
  const body = (r: { request(): { postData(): string | null } }) => r.request().postData() ?? ''
  const done = page.waitForResponse(
    (r) =>
      r.request().method() === 'PATCH' &&
      r.url().includes('/run-of-show/') &&
      body(r).includes('photo') &&
      body(r).includes('venue')
  )
  await editor.getByLabel('Photo').check()
  await editor.getByLabel('Venue').check()
  expect((await done).ok()).toBe(true)
  await page.reload()
  await row(page, 'Welcome').getByRole('button', { name: 'Edit Welcome' }).click()
  const again = page.getByRole('group', { name: 'Edit Welcome / blessing' })
  await expect(again.getByLabel('Photo')).toBeChecked()
  await expect(again.getByLabel('Venue')).toBeChecked()
})

test('run of show: an event without a start time gets TBD times', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning`)
  await expect(page.getByRole('button', { name: 'Start blank' })).toBeVisible()
  await page.getByRole('region', { name: 'Start a run of show' }).getByRole('button', { name: 'Standard wedding' }).click()
  await expect(rows(page)).toHaveCount(13)
  await expect(row(page, 'Grand entrance')).toContainText('TBD')
})

test("run of show API: another DJ's item is untouchable, template and moment guards", async ({ page, seededEvent }) => {
  const other = await seedEvent()
  try {
    const foreign = await seedRunOfShowItem(other.eventId, 'Foreign', { momentKey: 'dinner' })
    await seedRunOfShowItem(seededEvent.eventId, 'Mine', { momentKey: 'dinner' })
    await loginAsDj(page, seededEvent.djEmail)

    for (const eventId of [seededEvent.eventId, other.eventId]) {
      const url = `/api/dj/${eventId}/run-of-show/${foreign.id}`
      expect((await page.request.patch(url, { data: { title: 'hax' } })).status()).toBe(404)
      expect((await page.request.delete(url)).status()).toBe(404)
    }
    expect(
      (await page.request.post(`/api/dj/${seededEvent.eventId}/run-of-show/shift`, { data: { itemId: foreign.id, deltaMinutes: 5 } })).status()
    ).toBe(404)
    expect((await runOfShowRows(other.eventId)).map((r) => r.title)).toEqual(['Foreign'])

    const applied = await page.request.put(`/api/dj/${seededEvent.eventId}/run-of-show`, { data: { template: 'standard' } })
    expect(applied.status()).toBe(409)
    expect((await applied.json()).error).toBe('HAS_ITEMS')

    const dup = await page.request.post(`/api/dj/${seededEvent.eventId}/run-of-show`, {
      data: { title: 'Second dinner', momentKey: 'dinner' },
    })
    expect(dup.status()).toBe(409)
    expect((await dup.json()).error).toBe('MOMENT_EXISTS')
    expect((await runOfShowRows(seededEvent.eventId)).map((r) => r.title)).toEqual(['Mine'])
  } finally {
    await teardownEvent(other)
  }
})

test('run of show print: vendor view hides dj-only content, dj view shows it, noindex', async ({ page, seededEvent }) => {
  await updateSeededEvent(seededEvent.eventId, { starts_at: zonedToUtc('2030-06-15', '17:00', TZ), timezone: TZ })
  await seedRunOfShowItem(seededEvent.eventId, 'Cocktail hour', { position: 0, fields: { planned_minutes: 17 * 60 } })
  await seedRunOfShowItem(seededEvent.eventId, 'Grand entrance', {
    position: 1,
    fields: {
      planned_minutes: 18 * 60,
      script: 'SCRIPT-SECRET-123',
      dj_notes: 'DJNOTE-SECRET-456',
      song: { title: 'SONG-SECRET-789', artist: 'Some Artist' },
      vendor_notes: 'VENDOR-VISIBLE-NOTE',
      people: [{ name: 'Priya Raman', phonetic: 'PREE-yuh RAH-mun', role: 'maid of honor', partner: '' }],
    },
  })
  await loginAsDj(page, seededEvent.djEmail)

  await page.goto(`/dj/${seededEvent.eventId}/run-of-show/print?view=vendor`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Vendor sheet')
  await expect(page.locator('body')).toContainText('VENDOR-VISIBLE-NOTE')
  await expect(page.locator('body')).toContainText('Priya Raman (PREE-yuh RAH-mun), maid of honor')
  await expect(page.locator('body')).toContainText('Saturday, June 15, 2030')
  for (const secret of ['SCRIPT-SECRET-123', 'DJNOTE-SECRET-456', 'SONG-SECRET-789']) {
    await expect(page.locator('body')).not.toContainText(secret)
  }
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)

  await page.goto(`/dj/${seededEvent.eventId}/run-of-show/print`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('DJ sheet')
  for (const secret of ['SCRIPT-SECRET-123', 'DJNOTE-SECRET-456', 'SONG-SECRET-789']) {
    await expect(page.locator('body')).toContainText(secret)
  }
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
})

test('run of show print: no start time renders without a date; empty shows the empty page; buttons open a new tab', async ({
  page,
  seededEvent,
}) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/run-of-show/print`)
  await expect(page.getByRole('heading', { name: 'No run of show yet' })).toBeVisible()

  await seedRunOfShowItem(seededEvent.eventId, 'Dinner', { position: 0 })
  await page.goto(`/dj/${seededEvent.eventId}/run-of-show/print?view=vendor`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Vendor sheet')
  await expect(page.locator('body')).toContainText('TBD')
  await expect(page.locator('body')).not.toContainText('unavailable')
  await expect(page.locator('body')).not.toContainText(/(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, /)

  await page.goto(`/dj/${seededEvent.eventId}/planning`)
  const dj = page.getByRole('link', { name: 'Print DJ sheet' })
  await expect(dj).toHaveAttribute('target', '_blank')
  await expect(dj).toHaveAttribute('href', `/dj/${seededEvent.eventId}/run-of-show/print?view=dj`)
  await expect(page.getByRole('link', { name: 'Print vendor sheet' })).toHaveAttribute('href', /view=vendor/)
})

test('run of show: a time edit that runs into a pinned item shows the conflict marker', async ({ page, seededEvent }) => {
  await seedRunOfShowItem(seededEvent.eventId, 'Cocktail hour', {
    position: 0,
    fields: { planned_minutes: 600, duration_minutes: 30 },
  })
  await seedRunOfShowItem(seededEvent.eventId, 'Dinner', {
    position: 1,
    fields: { planned_minutes: 660, duration_minutes: 60, pinned: true },
  })
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning`)
  await expect(rows(page)).toHaveCount(2)
  await expect(page.getByText('Runs into a pinned item')).toHaveCount(0)

  await row(page, 'Cocktail hour').getByRole('button', { name: 'Edit Cocktail hour' }).click()
  await page.getByLabel('Time', { exact: true }).fill('10:45')
  await page.getByRole('button', { name: 'Apply time' }).click()
  await expect(row(page, 'Cocktail hour').getByText('Runs into a pinned item')).toBeVisible()
})

test('run of show: a shift past the end of the day shows the out-of-range marker', async ({ page, seededEvent }) => {
  await seedRunOfShowItem(seededEvent.eventId, 'Cocktail hour', { position: 0, fields: { planned_minutes: 0 } })
  await seedRunOfShowItem(seededEvent.eventId, 'Late set', { position: 1, fields: { planned_minutes: 2870 } })
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning`)
  await expect(rows(page)).toHaveCount(2)

  await row(page, 'Cocktail hour').getByRole('button', { name: 'Edit Cocktail hour' }).click()
  await page.getByLabel('Time', { exact: true }).fill('23:59')
  await expect(page.getByLabel('Shift the items after this by +1439 min')).toBeChecked()
  const shift = page.waitForResponse((r) => r.url().endsWith('/run-of-show/shift') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Apply time' }).click()
  expect((await shift).ok()).toBe(true)
  await expect(row(page, 'Late set').getByText('Shift hit the edge of the day')).toBeVisible()
})

test('run of show print: deleting an item advances Last updated', async ({ page, seededEvent }) => {
  const old = '2020-01-01T12:00:00Z'
  await seedRunOfShowItem(seededEvent.eventId, 'Dinner', { position: 0, fields: { updated_at: old } })
  const gone = await seedRunOfShowItem(seededEvent.eventId, 'Toasts', { position: 1, fields: { updated_at: old } })
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/run-of-show/print`)
  await expect(page.locator('body')).toContainText('Last updated Jan 1, 2020')

  expect((await page.request.delete(`/api/dj/${seededEvent.eventId}/run-of-show/${gone.id}`)).ok()).toBe(true)
  await page.goto(`/dj/${seededEvent.eventId}/run-of-show/print`)
  await expect(page.locator('body')).toContainText('Last updated')
  await expect(page.locator('body')).not.toContainText('Last updated Jan 1, 2020')
})

test('planning is not readable through the public API', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  expect((await page.request.patch(`/api/dj/${seededEvent.eventId}/planning`, { data: { venueAndContacts: 'SECRET-VENUE' } })).ok()).toBe(true)

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const headers = { apikey: key, authorization: `Bearer ${key}` }
  const table = await fetch(`${url}/rest/v1/event_planning?select=*`, { headers })
  const tableBody = await table.text()
  expect(tableBody).not.toContain('SECRET-VENUE')
  expect(table.ok && JSON.parse(tableBody).length > 0).toBe(false)
  const col = await fetch(`${url}/rest/v1/events?select=planning`, { headers })
  expect(col.ok).toBe(false)
})
