import { test, expect } from '@playwright/test'
import { uniqueName } from '../helpers'
import { fillByTestId, gotoAndHydrate } from './helpers'

test.describe('Home / group creation', () => {
  test('creates a group and redirects to admin page', async ({ page }) => {
    await gotoAndHydrate(page, '/')
    const name = uniqueName('Xmas')
    await fillByTestId(page, 'home-group-name', name)
    await page.getByTestId('home-create-group').click()

    await expect(page).toHaveURL(/\/groups\/[A-Za-z0-9]+\?token=/)
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await expect(page.getByText('Group Admin Area', { exact: true })).toBeVisible()
  })

  test('empty name does not navigate', async ({ page }) => {
    await gotoAndHydrate(page, '/')
    await page.getByTestId('home-create-group').click()
    await expect(page).toHaveURL(/\/$/)
  })
})
