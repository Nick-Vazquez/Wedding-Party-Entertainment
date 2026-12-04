import { test, expect } from './helpers/fixtures'

test('event link has preview metadata, noindex and a PNG card', async ({ page, request, seededEvent }) => {
  const { joinCode } = seededEvent
  const name = `e2e event ${joinCode}`
  await page.goto(`/event/${joinCode.toLowerCase()}`)

  await expect(page).toHaveTitle(name)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image')
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200')
  await expect(page.locator('meta[property="og:site_name"]')).toHaveCount(0)
  // The seeded event has neither subtitle nor date: no inherited app description.
  await expect(page.locator('meta[name="description"]')).toHaveCount(0)

  const image = await page.locator('meta[property="og:image"]').getAttribute('content')
  expect(image).toMatch(new RegExp(`^https?://.+/api/og/${joinCode}\\?v=[0-9a-f]{12}$`))

  // The configured origin may differ from the one under test, so request by path.
  const { pathname, search } = new URL(image!)
  const res = await request.get(pathname + search)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('image/png')
  expect(res.headers()['cache-control']).toContain('immutable')
})

test('find link has the same card; unknown codes get a generic one', async ({ page, request, seededEvent }) => {
  await page.goto(`/find/${seededEvent.joinCode}`)
  await expect(page).toHaveTitle(`e2e event ${seededEvent.joinCode}`)
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/api\/og\//)

  await page.goto('/find/NOPE00')
  await expect(page).toHaveTitle('Event')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)

  const res = await request.get('/api/og/NOPE00')
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('image/png')
})

test('other guest routes are noindex', async ({ page, seededEvent }) => {
  const code = seededEvent.joinCode
  for (const path of [`/play/${code}`, `/requests/${code}`, `/requests/${code}/display`, `/display/${code}`]) {
    await page.goto(path)
    await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute('content', /noindex/)
  }
})
