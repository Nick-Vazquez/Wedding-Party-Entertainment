// Doc 03 / S6: the DJ section nav, the phase-based entry redirect (D-28) and the
// Settings → Details rename (D-29). The default viewport (1280px) is the wide tier.
import { test, expect } from './helpers/fixtures'
import { updateSeededEvent } from './helpers/seed'
import { loginAsDj } from './helpers/djLogin'

// Magic-link logins in parallel are flaky locally (see trivia-editor.spec.ts).
test.describe.configure({ mode: 'serial' })

const HOUR = 60 * 60 * 1000
const inMs = (ms: number) => new Date(Date.now() + ms).toISOString()

test('entering an event lands on the section for its phase; deep links stay put', async ({ page, seededEvent }) => {
  const { eventId, djEmail } = seededEvent
  await updateSeededEvent(eventId, { starts_at: inMs(72 * HOUR), timezone: 'UTC' })
  await loginAsDj(page, djEmail)

  await page.goto(`/dj/${eventId}`)
  await expect(page).toHaveURL(new RegExp(`/dj/${eventId}/planning/run-of-show$`))
  const nav = page.getByRole('navigation', { name: 'Event sections' })
  await expect(nav.getByRole('link', { name: 'Planning' })).toHaveAttribute('aria-current', 'page')

  await page.goto(`/dj/${eventId}/guests`)
  await expect(page).toHaveURL(new RegExp(`/dj/${eventId}/guests$`))

  // Two hours before the start it's live.
  await updateSeededEvent(eventId, { starts_at: inMs(HOUR) })
  await page.goto(`/dj/${eventId}`)
  await expect(page).toHaveURL(new RegExp(`/dj/${eventId}/live$`))

  await updateSeededEvent(eventId, { ended_at: new Date().toISOString() })
  await page.goto(`/dj/${eventId}`)
  await expect(page).toHaveURL(new RegExp(`/dj/${eventId}/export$`))
  await expect(page.getByLabel('Keep recap private')).toBeVisible()
})

test('the old Settings URL redirects to Details', async ({ page, seededEvent }) => {
  const { eventId, djEmail } = seededEvent
  const response = await page.request.get(`/dj/${eventId}/settings`, { maxRedirects: 0 })
  expect(response.status()).toBe(308)
  expect(response.headers().location).toMatch(new RegExp(`/dj/${eventId}/details$`))

  await loginAsDj(page, djEmail)
  await page.goto(`/dj/${eventId}/settings`)
  await expect(page).toHaveURL(new RegExp(`/dj/${eventId}/details$`))
  await expect(page.getByRole('navigation', { name: 'Event sections' }).getByRole('link', { name: 'Details' })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await expect(page.getByText('Event details', { exact: true }).first()).toBeVisible()
})

test.describe('desktop tier', () => {
  test.use({ viewport: { width: 1100, height: 800 } })

  test('the sidebar is an icon rail with tooltips', async ({ page, seededEvent }) => {
    const { eventId, djEmail } = seededEvent
    await loginAsDj(page, djEmail)
    await page.goto(`/dj/${eventId}/live`)
    const guests = page.getByRole('navigation', { name: 'Event sections' }).getByRole('link', { name: 'Guests' })
    await expect(guests).toBeVisible()
    // Label hidden, so the visible text is empty; the name comes from aria-label.
    await expect(guests).toHaveAttribute('aria-label', 'Guests')
    await guests.hover()
    await expect(page.locator('[data-slot="tooltip-content"]')).toHaveText('Guests')
    await expect(page.getByTestId('section-nav-trigger')).toBeHidden()
  })
})

test.describe('phone tier', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('the trigger names the current section and the drawer navigates', async ({ page, seededEvent }) => {
    const { eventId, djEmail } = seededEvent
    await loginAsDj(page, djEmail)
    await page.goto(`/dj/${eventId}/live`)

    await expect(page.getByRole('navigation', { name: 'Event sections' })).toBeHidden()
    const trigger = page.getByTestId('section-nav-trigger')
    await expect(trigger).toHaveText(/^Live/)
    await trigger.click()

    const drawer = page.getByRole('dialog', { name: 'Event sections' })
    await expect(drawer).toBeVisible()
    // Live event: Event night is first and open; the other groups are folded.
    const groups = drawer.getByRole('button', { expanded: true })
    await expect(groups).toHaveText(['Event night'])
    await expect(drawer.getByRole('button').first()).toHaveText('Event night')
    await expect(drawer.getByRole('link', { name: 'Live' })).toHaveAttribute('aria-current', 'page')
    await expect(drawer.getByRole('link', { name: 'Guests' })).toBeHidden()

    await drawer.getByRole('button', { name: 'Plan', exact: true }).click()
    await drawer.getByRole('link', { name: 'Guests' }).click()
    await expect(page).toHaveURL(new RegExp(`/dj/${eventId}/guests$`))
    await expect(drawer).toBeHidden()
    await expect(trigger).toHaveText(/^Guests/)

    await trigger.click()
    await drawer.getByRole('button', { name: 'Event', exact: true }).click()
    await drawer.getByRole('link', { name: 'Details' }).click()
    await expect(page).toHaveURL(new RegExp(`/dj/${eventId}/details$`))
    await expect(trigger).toHaveText(/^Event details/)
  })
})
