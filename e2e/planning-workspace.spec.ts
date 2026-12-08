// Doc 03 option D: Planning sub-tabs, the changes rail (wide) and banner (below wide),
// URL-selected row editors (S5/S7), and triage 01 (questionnaire rows show the answer).
// The default viewport (1280px) is the wide tier.
import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { loginAsDj } from './helpers/djLogin'
import { questionnaireAppliedAnswers, seedQuestionnaire, seedRunOfShowItem, setQuestionnaireAnswers } from './helpers/seed'

const song = (title: string, artist: string) => ({
  title,
  artist,
  isrc: null,
  provider: null,
  providerTrackId: null,
  albumArtUrl: null,
})
const PERFECT = song('Perfect', 'Ed Sheeran')

const subTabs = (page: Page) => page.getByRole('navigation', { name: 'Planning' })
const ros = (page: Page, title: string) =>
  page.getByRole('list', { name: 'Run of show items' }).locator(':scope > li').filter({ hasText: title }).first()
const question = (page: Page, label: string) =>
  page.getByRole('list', { name: 'Questions' }).locator(':scope > li').filter({ hasText: label }).first()

test('sub-tabs are URLs: the bare section opens Run of show, and Back walks the tabs', async ({ page, seededEvent }) => {
  const { eventId } = seededEvent
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${eventId}/planning`)
  await expect(page).toHaveURL(new RegExp(`/dj/${eventId}/planning/run-of-show$`))
  await expect(subTabs(page).getByRole('link', { name: 'Run of show' })).toHaveAttribute('aria-current', 'page')
  // The section nav still marks Planning on a sub-tab.
  await expect(
    page.getByRole('navigation', { name: 'Event sections' }).getByRole('link', { name: 'Planning' })
  ).toHaveAttribute('aria-current', 'page')

  await subTabs(page).getByRole('link', { name: 'Questionnaire' }).click()
  await expect(page).toHaveURL(new RegExp(`/planning/questionnaire$`))
  await expect(page.getByRole('region', { name: 'Questionnaire', exact: true })).toBeVisible()
  await subTabs(page).getByRole('link', { name: 'Songs' }).click()
  await expect(page).toHaveURL(new RegExp(`/planning/songs$`))
  await expect(page.getByRole('region', { name: 'Must play', exact: true })).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/planning/questionnaire$`))
  await expect(subTabs(page).getByRole('link', { name: 'Questionnaire' })).toHaveAttribute('aria-current', 'page')
  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/planning/run-of-show$`))
})

test('opening run-of-show items writes ?item= without adding history; reload reopens it', async ({ page, seededEvent }) => {
  const { eventId } = seededEvent
  const a = await seedRunOfShowItem(eventId, 'Cocktail hour', { position: 0 })
  const b = await seedRunOfShowItem(eventId, 'Dinner', { position: 1 })
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${eventId}/planning/run-of-show`)
  const before = await page.evaluate(() => history.length)

  await ros(page, 'Cocktail hour').getByRole('button', { name: 'Edit Cocktail hour' }).click()
  await expect(page).toHaveURL(new RegExp(`\\?item=${a.id}$`))
  await expect(page.getByRole('group', { name: 'Edit Cocktail hour' })).toBeVisible()
  await ros(page, 'Dinner').getByRole('button', { name: 'Edit Dinner' }).click()
  await expect(page).toHaveURL(new RegExp(`\\?item=${b.id}$`))
  expect(await page.evaluate(() => history.length)).toBe(before)

  await page.reload()
  await expect(page.getByRole('group', { name: 'Edit Dinner' })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(new RegExp(`/planning/run-of-show$`))
  await expect(page.getByRole('group', { name: 'Edit Dinner' })).toHaveCount(0)
})

test('questionnaire rows show the saved answer, before and after apply (triage 01)', async ({ page, seededEvent }) => {
  const { eventId } = seededEvent
  await seedQuestionnaire(eventId)
  await seedRunOfShowItem(eventId, 'First dance', { position: 0, momentKey: 'first_dance' })
  await setQuestionnaireAnswers(eventId, {
    first_dance_song: { song: PERFECT, note: 'Acoustic version' },
    music_other: 'No line dances',
  })
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${eventId}/planning/questionnaire`)

  await expect(question(page, 'First dance song').getByTestId('question-answer')).toHaveText(
    'Perfect - Ed Sheeran - Acoustic version'
  )
  await expect(question(page, 'Anything else we should know?').getByTestId('question-answer')).toHaveText('No line dances')
  // Required and unanswered says so; optional and unanswered stays quiet.
  await expect(question(page, 'Your names')).toContainText('No answer yet')
  await expect(question(page, 'Cake cutting song').getByTestId('question-answer')).toHaveCount(0)
  await expect(question(page, 'Cake cutting song')).not.toContainText('No answer yet')

  // Opening the row shows the editor instead of the answer.
  await question(page, 'Anything else we should know?').getByRole('button', { name: /^Edit Anything else/ }).click()
  await expect(page).toHaveURL(/\?question=music_other$/)
  await expect(page.getByLabel('Label', { exact: true })).toHaveValue('Anything else we should know?')
  await page.getByRole('button', { name: 'Close' }).click()

  // Apply from the rail; the answers stay on the rows afterwards.
  const rail = page.getByRole('region', { name: 'Changes from the couple' })
  await rail.getByRole('button', { name: 'Apply all' }).click()
  await expect(rail).toHaveCount(0)
  await expect(question(page, 'First dance song').getByTestId('question-answer')).toHaveText(
    'Perfect - Ed Sheeran - Acoustic version'
  )
  await page.reload()
  await expect(question(page, 'Anything else we should know?').getByTestId('question-answer')).toHaveText('No line dances')
})

test('wide: the rail counts changes, highlights the target, yields to the editor, and apply updates the row', async ({
  page,
  seededEvent,
}) => {
  const { eventId } = seededEvent
  await seedQuestionnaire(eventId)
  await seedRunOfShowItem(eventId, 'First dance', { position: 0, momentKey: 'first_dance' })
  await seedRunOfShowItem(eventId, 'Dinner', { position: 1 })
  await setQuestionnaireAnswers(eventId, {
    first_dance_song: { song: PERFECT, note: '' },
    music_other: 'Play it loud',
  })
  await loginAsDj(page, seededEvent.djEmail)

  // From another sub-tab, a change that lands in Run of show offers "Go to".
  await page.goto(`/dj/${eventId}/planning/songs`)
  const rail = page.getByRole('region', { name: 'Changes from the couple' })
  await expect(page.getByRole('heading', { name: 'Changes from the couple (2)' })).toBeVisible()
  const change = rail.getByRole('listitem').filter({ hasText: 'First dance song' })
  await change.getByRole('link', { name: 'Go to Run of show' }).click()
  await expect(page).toHaveURL(new RegExp(`/planning/run-of-show$`))
  const row = ros(page, 'First dance')
  await expect(row).toHaveAttribute('data-highlighted', 'true')

  // In its own sub-tab, hovering the change highlights the row.
  await page.mouse.move(5, 5)
  await expect(row).not.toHaveAttribute('data-highlighted', 'true', { timeout: 5000 })
  await change.hover()
  await expect(row).toHaveAttribute('data-highlighted', 'true')
  await expect(ros(page, 'Dinner')).not.toHaveAttribute('data-highlighted', 'true')
  await expect(change.getByRole('link', { name: /Go to/ })).toHaveCount(0)

  // Decision 5: an open editor covers the rail; closing brings it back.
  await ros(page, 'Dinner').getByRole('button', { name: 'Edit Dinner' }).click()
  await expect(rail).toHaveCount(0)
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(rail).toBeVisible()

  // Apply: the row picks up the song and flashes; the change leaves the rail.
  await rail.getByRole('listitem').filter({ hasText: 'First dance song' }).getByRole('button', { name: 'Apply First dance song' }).click()
  await expect(row).toContainText('Perfect')
  await expect(row).toHaveAttribute('data-highlighted', 'true')
  await expect(page.getByRole('heading', { name: 'Changes from the couple (1)' })).toBeVisible()
  await expect(page.getByTestId('planning-dot')).toBeVisible()

  // Dismiss marks the last one seen without applying anything; the rail goes away.
  await rail.getByRole('button', { name: 'Dismiss Anything else we should know?' }).click()
  await expect(rail).toHaveCount(0)
  await expect(page.getByTestId('planning-dot')).toHaveCount(0)
  expect(await questionnaireAppliedAnswers(eventId)).toEqual({
    first_dance_song: { song: PERFECT, note: '' },
    music_other: 'Play it loud',
  })
})

test.describe('desktop', () => {
  test.use({ viewport: { width: 1100, height: 800 } })

  test('one right-edge surface: Review closes the row editor, and opening a row closes Review (S5)', async ({
    page,
    seededEvent,
  }) => {
    const { eventId } = seededEvent
    await seedQuestionnaire(eventId)
    await seedRunOfShowItem(eventId, 'First dance', { position: 0, momentKey: 'first_dance' })
    await seedRunOfShowItem(eventId, 'Dinner', { position: 1 })
    await setQuestionnaireAnswers(eventId, { first_dance_song: { song: PERFECT, note: '' } })
    await loginAsDj(page, seededEvent.djEmail)
    await page.goto(`/dj/${eventId}/planning/run-of-show`)

    const panels = page.locator('[data-slot="row-editor-panel"]')
    const rowEditor = page.getByRole('dialog', { name: 'Dinner' })
    const review = page.getByRole('dialog', { name: 'Changes from the couple (1)' })

    await ros(page, 'Dinner').getByRole('button', { name: 'Edit Dinner' }).click()
    await expect(rowEditor).toBeVisible()
    await expect(page).toHaveURL(/\?item=/)

    // The overlay panel covers the right edge; Review must sit clear of it on any font metrics.
    const reviewBox = await page.getByRole('button', { name: 'Review' }).boundingBox()
    const panelBox = await panels.first().boundingBox()
    expect(reviewBox!.x + reviewBox!.width).toBeLessThan(panelBox!.x)

    await page.getByRole('button', { name: 'Review' }).click()
    await expect(review).toBeVisible()
    await expect(rowEditor).toHaveCount(0)
    await expect(page).not.toHaveURL(/item=/)
    await expect(panels).toHaveCount(1)

    await ros(page, 'Dinner').getByRole('button', { name: 'Edit Dinner' }).click()
    await expect(rowEditor).toBeVisible()
    await expect(review).toHaveCount(0)
    await expect(panels).toHaveCount(1)
  })
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('a banner opens the changes in a sheet; apply updates the row and the banner goes', async ({ page, seededEvent }) => {
    const { eventId } = seededEvent
    await seedQuestionnaire(eventId)
    await seedRunOfShowItem(eventId, 'First dance', { position: 0, momentKey: 'first_dance' })
    await setQuestionnaireAnswers(eventId, { first_dance_song: { song: PERFECT, note: '' } })
    await loginAsDj(page, seededEvent.djEmail)
    await page.goto(`/dj/${eventId}/planning/run-of-show`)

    await expect(page.getByText('1 change from the couple')).toBeVisible()
    await page.getByRole('button', { name: 'Review' }).click()
    const sheet = page.getByRole('dialog', { name: 'Changes from the couple (1)' })
    await expect(sheet).toBeVisible()
    await sheet.getByRole('button', { name: 'Apply First dance song' }).click()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByText('1 change from the couple')).toHaveCount(0)
    await expect(ros(page, 'First dance')).toHaveAttribute('data-highlighted', 'true')
    await page.reload()
    await ros(page, 'First dance').getByRole('button', { name: 'Edit First dance' }).click()
    await expect(page.getByRole('dialog', { name: 'First dance' })).toContainText('Perfect')
  })
})
