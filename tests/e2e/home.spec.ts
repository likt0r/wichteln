import { test, expect } from '@playwright/test'
import { uniqueName } from '../helpers'
import { fillByTestId, gotoAndHydrate, reloadAndHydrate } from './helpers'

test.describe('Home / group creation', () => {
  test('creates a group, redirects to admin page, and persists after reload @smoke', async ({ page }) => {
    await gotoAndHydrate(page, '/')
    const name = uniqueName('Xmas')
    await fillByTestId(page, 'home-group-name', name)
    await page.getByTestId('home-create-group').click()

    await expect(page).toHaveURL(/\/groups\/[A-Za-z0-9]+\?token=/)
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await expect(page.getByTestId('group-admin-area')).toBeVisible()

    await reloadAndHydrate(page)
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await expect(page.getByTestId('group-admin-area')).toBeVisible()
  })

  test('empty or whitespace-only name does not navigate', async ({ page }) => {
    await gotoAndHydrate(page, '/')
    await page.getByTestId('home-create-group').click()
    await expect(page).toHaveURL(/\/$/)

    await fillByTestId(page, 'home-group-name', '   ')
    await page.getByTestId('home-create-group').click()
    await expect(page).toHaveURL(/\/$/)
  })
})
