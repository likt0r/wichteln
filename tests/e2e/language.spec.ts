import { test, expect } from '@playwright/test'
import { gotoAndHydrate, reloadAndHydrate } from './helpers'

test.describe('i18n', () => {
  test('language can be switched to German and persists after reload @smoke', async ({ page }) => {
    await gotoAndHydrate(page, '/')

    const trigger = page.getByTestId('locale-select')
    await expect(trigger).toBeVisible()
    await expect(trigger).toContainText('English')
    await trigger.click()
    await page.getByRole('option', { name: /Deutsch/i }).click()

    await expect(page.getByTestId('home-create-group')).toContainText('Gruppe erstellen')

    await reloadAndHydrate(page)
    await expect(page.getByTestId('locale-select')).toContainText('Deutsch')
    await expect(page.getByTestId('home-create-group')).toContainText('Gruppe erstellen')
  })
})
