// Doc 02: the DJ Guests pane. Search, the URL-replaced row editor (S7, D-14), and
// deleting a table (S14). The default viewport (1280px) is the wide tier.
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { guestTableId, seedAnswerVote, seedGuest, seedQuestion, seedSession } from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

// Magic-link logins in parallel are flaky locally (see trivia-editor.spec.ts).
test.describe.configure({ mode: 'serial' })

const guestList = (page: Page) => page.getByRole('region', { name: 'Guests' })

test('search filters the guest list by name and table, accent-insensitively', async ({ page, seededEvent }) => {
  const { eventId, djEmail, tables } = seededEvent
  await seedGuest(eventId, 'Ana Álvarez', tables[0].id)
  await seedGuest(eventId, 'Ben Brooks')
  await seedGuest(eventId, 'José Ortiz', tables[1].id)

  await loginAsDj(page, djEmail)
  await page.goto(`/dj/${eventId}/guests`)
  await expect(page.getByText('Guests (3 · 1 unassigned)')).toBeVisible()

  const search = page.getByRole('textbox', { name: 'Search guests or tables' })
  const list = guestList(page)
  await search.fill('jose')
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(list.getByRole('button', { name: /José Ortiz/ })).toBeVisible()

  await search.fill(tables[0].label)
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(list.getByRole('button', { name: /Ana Álvarez/ })).toBeVisible()

  await search.fill('Zed')
  await expect(list.getByText('No guests match "Zed"')).toBeVisible()
  await list.getByRole('button', { name: 'Add "Zed" as a guest' }).click()
  await expect(page.getByRole('textbox', { name: 'Guest name' })).toHaveValue('Zed')
  await expect(page.getByRole('textbox', { name: 'Guest name' })).toBeFocused()

  await page.getByRole('button', { name: 'Clear guest search' }).click()
  await expect(search).toHaveValue('')
  await expect(search).toBeFocused()
  await expect(list.getByRole('button')).toHaveCount(3)

  // Wide tier: the table rail filters the list.
  await page.getByRole('button', { name: new RegExp(`^${tables[1].label}`) }).click()
  await expect(list.getByRole('button')).toHaveCount(1)
  await page.getByRole('button', { name: /^Unassigned/ }).click()
  await expect(list.getByRole('button', { name: /Ben Brooks/ })).toBeVisible()
  await expect(list.getByRole('button')).toHaveCount(1)
})

test('opening a guest replaces ?guest= without adding history, and saves', async ({ page, seededEvent }) => {
  const { eventId, djEmail, tables } = seededEvent
  const ana = await seedGuest(eventId, 'Ana Álvarez', tables[0].id)
  const ben = await seedGuest(eventId, 'Ben Brooks')

  await loginAsDj(page, djEmail)
  await page.goto(`/dj/${eventId}/guests`)
  const before = await page.evaluate(() => history.length)
  const list = guestList(page)

  await list.getByRole('button', { name: /Ana Álvarez/ }).click()
  await expect(page).toHaveURL(new RegExp(`\\?guest=${ana.id}$`))
  const editor = page.getByRole('complementary', { name: 'Ana Álvarez' })
  await expect(editor).toBeVisible()
  await expect(list.getByRole('button', { name: /Ana Álvarez/ })).toHaveAttribute('aria-current', 'true')

  await list.getByRole('button', { name: /Ben Brooks/ }).click()
  await expect(page).toHaveURL(new RegExp(`\\?guest=${ben.id}$`))
  expect(await page.evaluate(() => history.length)).toBe(before)

  // The URL survives a reload (S7).
  await page.reload()
  const benEditor = page.getByRole('complementary', { name: 'Ben Brooks' })
  await expect(benEditor).toBeVisible()
  await benEditor.getByRole('combobox', { name: 'Table' }).selectOption({ label: tables[1].label })
  await benEditor.getByRole('button', { name: 'Save' }).click()
  await expect(benEditor).toHaveCount(0)
  await expect(page).not.toHaveURL(/guest=/)
  await expect(list.getByRole('button', { name: new RegExp(`Ben Brooks.*${tables[1].label}`) })).toBeVisible()
  expect(await guestTableId(ben.id)).toBe(tables[1].id)
})

test('deleting a table names the consequences and unassigns its guests', async ({ page, seededEvent }) => {
  const { eventId, djEmail, tables } = seededEvent
  const [target, empty] = tables
  const ana = await seedGuest(eventId, 'Ana Álvarez', target.id)
  const ben = await seedGuest(eventId, 'Ben Brooks', target.id)
  const question = await seedQuestion(eventId, 1, 'Q?', ['a', 'b'], 0)
  const session = await seedSession(eventId, question.id)
  await seedAnswerVote({ sessionId: session.id, questionId: question.id, tableId: target.id })

  await loginAsDj(page, djEmail)
  await page.goto(`/dj/${eventId}/guests`)

  // Zero case: the modal says so instead of reading as boilerplate.
  await page.getByRole('button', { name: `Edit ${empty.label}` }).click()
  await expect(page).toHaveURL(new RegExp(`\\?table=${empty.id}$`))
  await page.getByRole('button', { name: 'Delete table' }).click()
  const zeroDialog = page.getByRole('alertdialog', { name: `Delete ${empty.label}?` })
  await expect(zeroDialog).toContainText('No guests are seated here.')
  await zeroDialog.getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: `Edit ${target.label}` }).click()
  await expect(page).toHaveURL(new RegExp(`\\?table=${target.id}$`))
  await page.getByRole('button', { name: 'Delete table' }).click()
  const dialog = page.getByRole('alertdialog', { name: `Delete ${target.label}?` })
  await expect(dialog).toContainText('2 guests will be unassigned.')
  await expect(dialog).toContainText('1 trivia answer given at this table will be deleted too')
  await dialog.getByRole('button', { name: 'Delete table' }).click()

  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: `Edit ${target.label}` })).toHaveCount(0)
  await expect(page.getByText('Tables (1)')).toBeVisible()
  await expect(page.getByText('Guests (2 · 2 unassigned)')).toBeVisible()
  expect(await guestTableId(ana.id)).toBeNull()
  expect(await guestTableId(ben.id)).toBeNull()
})

test('phone: tables open in a bottom sheet and rename in place', async ({ page, seededEvent }) => {
  const { eventId, djEmail, tables } = seededEvent
  await page.setViewportSize({ width: 390, height: 844 })
  await loginAsDj(page, djEmail)
  await page.goto(`/dj/${eventId}/guests`)

  const tablesList = page.getByRole('region', { name: 'Tables' })
  await tablesList.getByRole('button', { name: new RegExp(`^${tables[0].label}`) }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: tables[0].label })).toBeVisible()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('textbox', { name: 'Label' }).fill('Head table')
  await sheet.getByRole('button', { name: 'Rename' }).click()
  await expect(sheet.getByText('Table renamed.')).toBeVisible()
  // The modal sheet makes the page behind it inert; close it to read the list.
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page).not.toHaveURL(/table=/)
  await expect(tablesList.getByRole('button', { name: /^Head table/ })).toBeVisible()
})

test('desktop tier: the rail collapses to a filter select, the editor overlays', async ({ page, seededEvent }) => {
  const { eventId, djEmail, tables } = seededEvent
  await seedGuest(eventId, 'Ana Álvarez', tables[0].id)
  await seedGuest(eventId, 'José Ortiz', tables[1].id)
  await page.setViewportSize({ width: 1100, height: 800 })
  await loginAsDj(page, djEmail)
  await page.goto(`/dj/${eventId}/guests`)

  const list = guestList(page)
  await page.getByRole('combobox', { name: 'Filter by table' }).selectOption({ label: `${tables[1].label} (1)` })
  await expect(list.getByRole('button')).toHaveCount(1)
  await list.getByRole('button', { name: /José Ortiz/ }).click()
  await expect(page.getByRole('dialog', { name: 'José Ortiz' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'José Ortiz' })).toHaveCount(0)
  await expect(page).not.toHaveURL(/guest=/)
})

test('phone: the table chip row filters, composes with search, and survives a resize to desktop', async ({
  page,
  seededEvent,
}) => {
  const { eventId, djEmail, tables } = seededEvent
  const [one, two] = tables
  await seedGuest(eventId, 'Ana Álvarez', one.id)
  await seedGuest(eventId, 'Andy Ng', two.id)
  await seedGuest(eventId, 'Ben Brooks')
  await page.setViewportSize({ width: 390, height: 844 })
  await loginAsDj(page, djEmail)
  await page.goto(`/dj/${eventId}/guests`)

  const list = guestList(page)
  const chips = page.getByRole('group', { name: 'Filter guests by table' })
  const all = chips.getByRole('button', { name: 'All, 3 guests' })
  const twoChip = chips.getByRole('button', { name: `${two.label}, 1 guest` })
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  await expect(chips.getByRole('button', { name: 'Unassigned, 1 guest' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Filter by table' })).toHaveCount(0)
  // 44px touch targets.
  expect((await twoChip.boundingBox())!.height).toBeGreaterThanOrEqual(44)

  await twoChip.click()
  await expect(twoChip).toHaveAttribute('aria-pressed', 'true')
  await expect(all).toHaveAttribute('aria-pressed', 'false')
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(list.getByRole('button', { name: /Andy Ng/ })).toBeVisible()
  await expect(page.getByText(`Showing 1 guest at ${two.label}`)).toBeVisible()

  // S17: the search narrows within the table, and the copy names both.
  const search = page.getByRole('textbox', { name: 'Search guests or tables' })
  await search.fill('ana')
  await expect(list.getByText(`No guests at ${two.label} match "ana"`)).toBeVisible()
  await expect(page.getByText(`Showing 0 guests at ${two.label} matching "ana"`)).toBeVisible()
  // The add shortcut pre-selects the filtered table.
  await list.getByRole('button', { name: 'Add "ana" as a guest' }).click()
  await expect(page.getByRole('textbox', { name: 'Guest name' })).toHaveValue('ana')
  await expect(page.getByRole('combobox', { name: 'Table', exact: true })).toHaveValue(two.id)

  await search.fill('an')
  await expect(list.getByRole('button')).toHaveCount(1)
  await all.click()
  await expect(list.getByRole('button')).toHaveCount(2)

  // One filter across tiers: the desktop select shows the table picked on phone.
  await search.fill('')
  await twoChip.click()
  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(page.getByRole('combobox', { name: 'Filter by table' })).toHaveValue(two.id)
  await expect(chips).toHaveCount(0)
  await expect(list.getByRole('button')).toHaveCount(1)
})
