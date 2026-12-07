import type { Page } from '@playwright/test'
import { test, expect } from './helpers/fixtures'
import { loginAsDj } from './helpers/djLogin'

async function addTyped(page: Page, list: string, title: string, artist: string) {
  const section = page.getByRole('region', { name: list, exact: true })
  await section.getByLabel('Song title').fill(title)
  await section.getByLabel('Artist').fill(artist)
  await section.getByRole('button', { name: 'Use as typed' }).click()
}

// dnd-kit KeyboardSensor; gating mirrors e2e/trivia-editor.spec.ts.
async function keyboardMoveUp(page: Page, list: string, handleIndex: number) {
  const handles = page.getByRole('region', { name: list, exact: true }).getByRole('button', { name: 'Reorder song' })
  const handle = handles.nth(handleIndex)
  await handle.focus()
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await page.keyboard.press('ArrowUp')
  await expect(handles.nth(handleIndex - 1).locator('xpath=..')).toHaveAttribute(
    'style',
    /translate3d\(0px, [1-9][\d.]*px/
  )
  await page.keyboard.press('Space')
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true')
}

test('planning tab: song lists', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto(`/dj/${seededEvent.eventId}/planning`)
  await expect(page.getByRole('heading', { name: 'Songs' })).toBeVisible()

  const dnp = page.getByRole('region', { name: 'Do not play', exact: true })
  await addTyped(page, 'Do not play', 'Shout', 'Tears for Fears')
  await expect(dnp.getByText('Shout')).toBeVisible()
  await addTyped(page, 'Do not play', 'Shout', 'Tears for Fears')
  await expect(dnp.getByText('Already on this list')).toBeVisible()
  await expect(dnp.getByText('Shout')).toHaveCount(1)

  const must = page.getByRole('region', { name: 'Must play', exact: true })
  await addTyped(page, 'Must play', 'First Song', 'Artist A')
  await expect(must.getByText('First Song')).toBeVisible()
  await addTyped(page, 'Must play', 'Second Song', 'Artist B')
  await expect(must.getByText('Second Song')).toBeVisible()

  const reorder = page.waitForResponse(
    (res) => res.url().includes('/songs/reorder') && res.request().method() === 'PATCH'
  )
  await keyboardMoveUp(page, 'Must play', 1)
  expect((await reorder).ok()).toBe(true)

  await page.reload()
  await expect(must.locator('li')).toHaveText([/Second Song/, /First Song/])
  await expect(dnp.getByText('Shout')).toHaveCount(1)
})
