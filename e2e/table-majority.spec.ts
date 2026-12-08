import type { Browser, Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import {
  listVoteTables,
  seedGuest,
  seedQuestion,
  seedSession,
  setGuestTable,
  setQuestionRevealed,
  setSessionStatus,
  type SeededEvent,
} from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

async function openPhone(browser: Browser, event: SeededEvent, tableLabel: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  await page.goto(`/play/${event.joinCode}`)
  await page.getByRole('button', { name: tableLabel }).click()
  return page
}

const choice = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const split = (page: Page, table: string) => page.getByRole('region', { name: `${table} votes` })
const row = (page: Page, table: string, letterAndChoice: string) =>
  split(page, table).getByRole('listitem').filter({ hasText: letterAndChoice })

test('two phones at one table split, agree on one answer, and are scored on it', async ({ browser, page, seededEvent }) => {
  const [one, two] = seededEvent.tables.map((t) => t.label)
  await seedQuestion(seededEvent.eventId, 0, 'Which band?', ['Abba', 'Queen'], 0)

  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/session`)
  await expect(page.getByRole('heading', { name: 'Trivia', level: 1 })).toBeVisible()

  const display = await (await browser.newContext()).newPage()
  await display.goto(`/display/${seededEvent.joinCode}`)
  const first = await openPhone(browser, seededEvent, one)
  const second = await openPhone(browser, seededEvent, one)
  await expect(first.getByText("You're in!", { exact: false })).toBeVisible()
  await expect(second.getByText("You're in!", { exact: false })).toBeVisible()

  await page.getByRole('button', { name: 'Start trivia' }).click()

  await choice(first, 'Abba').click()
  await expect(split(second, one).getByText("Table's answer: A")).toBeVisible()
  await expect(display.getByText('1 / 2 tables answered')).toBeVisible()

  // A 1-1 tie goes to the choice that got there first.
  await choice(second, 'Queen').click()
  for (const phone of [first, second]) {
    await expect(row(phone, one, '[A]')).toContainText('1')
    await expect(row(phone, one, '[B]')).toContainText('1')
    await expect(split(phone, one).getByText("Table's answer: A")).toBeVisible()
  }
  await expect(row(first, one, '[A]')).toContainText('your pick')
  await expect(row(second, one, '[B]')).toContainText('your pick')

  // Changing a vote moves the majority.
  await choice(first, 'Queen').click()
  await expect(split(second, one).getByText("Table's answer: B")).toBeVisible()
  await choice(first, 'Abba').click()
  await expect(split(second, one).getByText("Table's answer: B")).toBeVisible()

  // Switching table mid-question takes the vote along.
  await first.getByRole('button', { name: 'Change' }).click()
  await first.getByRole('button', { name: two }).click()
  await expect(split(first, two).getByText("Table's answer: A")).toBeVisible()
  await expect(row(second, one, '[A]')).toContainText('0')
  await expect(display.getByText('2 / 2 tables answered')).toBeVisible()
  await expect(page.getByText('2 / 2 tables answered')).toBeVisible()

  // A reload keeps the pick.
  await second.reload()
  await expect(row(second, one, '[B]')).toContainText('your pick')

  await page.getByRole('button', { name: 'Reveal answer' }).click()
  // Only answered tables, badged after the reveal (S16: by name, not colour).
  for (const board of [page, display]) {
    await expect(board.getByRole('listitem', { name: `${two}, correct` })).toBeVisible()
    await expect(board.getByRole('listitem', { name: `${one}, incorrect` })).toBeVisible()
  }

  // Table 1 answered Queen (wrong), table 2 Abba (right).
  await expect(second.getByText('Wrong! The correct answer was option 1.')).toBeVisible()
  await expect(first.getByText('Correct! The correct answer was option 1.')).toBeVisible()
  await expect(choice(first, 'Queen')).toBeDisabled()
  for (const board of [page, display]) {
    // The big screen moves to standings about 10 seconds after the reveal.
    await expect(board.getByRole('row').filter({ hasText: two })).toContainText('1 correct', { timeout: 20_000 })
    await expect(board.getByRole('row').filter({ hasText: one })).toContainText('0 correct')
  }
})

test('a reseated guest takes their vote along on reload, and closed questions reject votes', async ({
  page,
  seededEvent,
}) => {
  const [one, two] = seededEvent.tables
  const question = await seedQuestion(seededEvent.eventId, 0, 'Which band?', ['Abba', 'Queen'], 0)
  const guest = await seedGuest(seededEvent.eventId, 'Robin', one.id)
  const session = await seedSession(seededEvent.eventId, question.id)

  await page.addInitScript(
    // Runs on every load, so it must not wipe the voter ID saved on the first one.
    ([key, value]) => {
      if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value)
    },
    [`guest:${seededEvent.eventId}`, JSON.stringify({ guestId: guest.id, guestName: 'Robin' })]
  )
  await page.goto(`/play/${seededEvent.joinCode}`)
  await choice(page, 'Queen').click()
  await expect(split(page, one.label).getByText("Table's answer: B")).toBeVisible()

  await setGuestTable(guest.id, two.id)
  await page.reload()
  await expect(split(page, two.label).getByText("Table's answer: B")).toBeVisible()
  await expect(row(page, two.label, '[B]')).toContainText('your pick')
  expect(await listVoteTables(session.id)).toEqual([two.id])

  const vote = {
    sessionId: session.id,
    questionId: question.id,
    tableId: two.id,
    voterId: '11111111-1111-4111-8111-111111111111',
    choiceIndex: 0,
  }
  const send = async (patch: object) => (await page.request.post('/api/answers', { data: { ...vote, ...patch } })).status()
  expect(await send({ voterId: 'nope' })).toBe(400)
  expect(await send({ choiceIndex: 2 })).toBe(409)
  expect(await send({ questionId: '22222222-2222-4222-8222-222222222222' })).toBe(409)
  await setSessionStatus(session.id, 'revealed')
  expect(await send({})).toBe(409)
  // D3 (0058): a revealed question stays closed even if the session runs it again.
  await setQuestionRevealed(question.id)
  await setSessionStatus(session.id, 'running')
  expect(await send({})).toBe(409)
})
