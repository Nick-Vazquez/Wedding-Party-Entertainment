import { createClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { seedGuest, type SeededEvent } from './helpers/seed'

// Stands in for the DJ: session control and guest-list edits, without the UI.
function serviceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

async function startSession(eventId: string, status = 'pending') {
  const { error } = await serviceClient().from('sessions').insert({ event_id: eventId, status })
  if (error) throw error
}

async function setSessionStatus(eventId: string, status: string) {
  const { error } = await serviceClient().from('sessions').update({ status }).eq('event_id', eventId)
  if (error) throw error
}

async function moveGuest(guestId: string, tableId: string) {
  const { error } = await serviceClient().from('guests').update({ table_id: tableId }).eq('id', guestId)
  if (error) throw error
}

// Links through the real name prompt on the event page.
async function linkAs(page: Page, event: SeededEvent, name: string) {
  await page.goto(`/event/${event.joinCode}`)
  await page.getByPlaceholder('Type your name').fill(name)
  await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

const playingFor = (page: Page, label: string) => page.getByText(`Playing for ${label}`)
const picker = (page: Page) => page.getByRole('heading', { name: 'Pick your table' })

test('seated guest skips the picker, follows DJ moves, and a manual change persists', async ({ page, seededEvent }) => {
  const [first, second] = seededEvent.tables
  const guest = await seedGuest(seededEvent.eventId, 'Seated Seraphina Quill', first.id)
  await startSession(seededEvent.eventId)
  await linkAs(page, seededEvent, 'Seated Seraphina Quill')

  await page.goto(`/play/${seededEvent.joinCode}`)
  await expect(playingFor(page, first.label)).toBeVisible()
  await expect(picker(page)).toHaveCount(0)

  await moveGuest(guest.id, second.id)
  await page.reload()
  await expect(playingFor(page, second.label)).toBeVisible()

  await page.getByRole('button', { name: 'Change' }).click()
  await page.getByRole('button', { name: first.label }).click()
  await expect(playingFor(page, first.label)).toBeVisible()
  await page.reload()
  await expect(playingFor(page, first.label)).toBeVisible()

  // Picking the assigned table goes back to following the DJ.
  await page.getByRole('button', { name: 'Change' }).click()
  await page.getByRole('button', { name: second.label }).click()
  await moveGuest(guest.id, first.id)
  await page.reload()
  await expect(playingFor(page, first.label)).toBeVisible()
})

test('freeform guest sees the picker and the pick is kept', async ({ page, seededEvent }) => {
  const table = seededEvent.tables[1]
  await startSession(seededEvent.eventId)
  await page.goto(`/event/${seededEvent.joinCode}`)
  await page.getByPlaceholder('Type your name').fill('Freeform Fenwick')
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.goto(`/play/${seededEvent.joinCode}`)
  await page.getByRole('button', { name: table.label }).click()
  await page.reload()
  await expect(playingFor(page, table.label)).toBeVisible()
})

test('linked but unseated guest sees the picker', async ({ page, seededEvent }) => {
  await seedGuest(seededEvent.eventId, 'Unseated Ursula Penrose', null)
  await startSession(seededEvent.eventId)
  await linkAs(page, seededEvent, 'Unseated Ursula Penrose')

  await page.goto(`/play/${seededEvent.joinCode}`)
  await expect(picker(page)).toBeVisible()
})

test('legacy device keys are moved over without signing the guest out', async ({ page, seededEvent }) => {
  const table = seededEvent.tables[1]
  await startSession(seededEvent.eventId)
  await page.goto('/')
  await page.evaluate(
    ({ code, eventId, tableId }) => {
      localStorage.setItem(`guestName:${code}`, 'Legacy Lou')
      localStorage.setItem(`tableId:${eventId}`, tableId)
    },
    { code: seededEvent.joinCode, eventId: seededEvent.eventId, tableId: table.id }
  )

  await page.goto(`/play/${seededEvent.joinCode}`)
  await expect(playingFor(page, table.label)).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('guest') || k.startsWith('table'))))
    .toEqual([`guest:${seededEvent.eventId}`])

  await page.goto(`/event/${seededEvent.joinCode}`)
  await expect(page.getByRole('button', { name: 'LL' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('event page shows and hides the trivia hint live, preferring the manual pick', async ({ page, seededEvent }) => {
  const [seat, other] = seededEvent.tables
  await seedGuest(seededEvent.eventId, 'Hinted Horatio Blackwood', seat.id)
  await linkAs(page, seededEvent, 'Hinted Horatio Blackwood')
  const hint = (label: string) => page.getByRole('link', { name: `Trivia's starting: you're on ${label} → Play` })
  const anyHint = page.getByText("Trivia's starting", { exact: false })
  await expect(anyHint).toHaveCount(0)

  // No reload from here: the row is created, then set running.
  await startSession(seededEvent.eventId)
  await setSessionStatus(seededEvent.eventId, 'running')
  await expect(hint(seat.label)).toBeVisible()

  await setSessionStatus(seededEvent.eventId, 'finished')
  await expect(anyHint).toHaveCount(0)
  await setSessionStatus(seededEvent.eventId, 'running')

  await hint(seat.label).click()
  await page.getByRole('button', { name: 'Change' }).click()
  await page.getByRole('button', { name: other.label }).click()
  await page.goto(`/event/${seededEvent.joinCode}`)
  await expect(hint(other.label)).toBeVisible()
})

test('the table cannot be changed until the seat has loaded', async ({ page, seededEvent }) => {
  const [first, second] = seededEvent.tables
  await seedGuest(seededEvent.eventId, 'Slow Sylvester Vane', first.id)
  await startSession(seededEvent.eventId)
  await linkAs(page, seededEvent, 'Slow Sylvester Vane')
  await page.goto(`/play/${seededEvent.joinCode}`)
  await page.getByRole('button', { name: 'Change' }).click()
  await page.getByRole('button', { name: second.label }).click()

  // With a manual pick the page renders without waiting for the seat. A pick made
  // then can't be compared with the seat, so choosing the seat would pin the device.
  let releaseSeat = () => {}
  const held = new Promise<void>((resolve) => (releaseSeat = resolve))
  await page.route('**/api/guests/**', async (route) => {
    await held
    await route.continue()
  })
  await page.reload()
  await expect(playingFor(page, second.label)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change' })).toBeDisabled()

  releaseSeat()
  await expect(page.getByRole('button', { name: 'Change' })).toBeEnabled()
})
