import { test, expect } from './helpers/fixtures'
import { loginAsDj } from './helpers/djLogin'
import { seedPlanningTemplate, planningTemplateNames } from './helpers/seed'

test('account page: rename and delete saved templates', async ({ page, seededEvent }) => {
  await loginAsDj(page, seededEvent.djEmail)
  await page.goto('/dj/account')
  await expect(page.getByText('No saved templates yet')).toBeVisible()

  await seedPlanningTemplate(seededEvent.djUserId, 'run_of_show', 'Garden wedding')
  await page.goto('/dj/account')
  const section = page.getByRole('region', { name: 'Run of show', exact: true })
  await expect(section.getByLabel('Template name')).toHaveValue('Garden wedding')

  await section.getByLabel('Template name').fill('Barn wedding')
  await section.getByRole('button', { name: 'Rename' }).click()
  await expect(page.getByText('Template renamed.')).toBeVisible()
  await expect(section.getByLabel('Template name')).toHaveValue('Barn wedding')
  expect(await planningTemplateNames(seededEvent.djUserId)).toEqual(['Barn wedding'])

  await section.getByRole('link', { name: 'Delete' }).click()
  await section.getByRole('button', { name: 'Confirm delete' }).click()
  await expect(page.getByText('Template deleted.')).toBeVisible()
  await expect(page.getByText('No saved templates yet')).toBeVisible()
  expect(await planningTemplateNames(seededEvent.djUserId)).toEqual([])
})
