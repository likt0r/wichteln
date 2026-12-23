import { test, expect } from '@playwright/test'
import { NOADMIN_BASE_URL } from '../helpers'
import { gotoAndHydrate } from './helpers'

test.describe('No-admin server', () => {
  test.use({ baseURL: NOADMIN_BASE_URL, locale: 'en-US' })

  test('admin page shows disabled message', async ({ page }) => {
    await gotoAndHydrate(page, '/admin')
    await expect(page.getByTestId('admin-disabled')).toBeVisible()
  })
})
