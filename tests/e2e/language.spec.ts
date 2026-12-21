import { test, expect } from '@playwright/test'
import { gotoAndHydrate } from './helpers'

test.describe('i18n', () => {
  test('language can be switched to German and persists after reload', async ({ page }) => {
    await gotoAndHydrate(page, '/')

    // Nuxt UI ULocaleSelect (SelectMenu) renders a trigger button in the footer.
    const trigger = page.locator('footer').getByRole('button').first()
    await expect(trigger).toBeVisible()
    await expect(trigger).toContainText('English')
    await trigger.click()
    await page.getByRole('option', { name: /Deutsch/i }).click()

    await expect(page.getByTestId('home-create-group')).toContainText('Gruppe erstellen')

    await page.reload()
    await expect(page.locator('footer').getByRole('button').first()).toContainText('Deutsch')
    await expect(page.getByTestId('home-create-group')).toContainText('Gruppe erstellen')
  })
})
