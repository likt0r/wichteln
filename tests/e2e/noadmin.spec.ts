import { test, expect } from '@playwright/test'
import { NOADMIN_BASE_URL } from '../helpers'
import { gotoAndHydrate } from './helpers'

test.describe('No-admin server', () => {
  test.use({ baseURL: NOADMIN_BASE_URL, locale: 'en-US' })

  test('admin page shows disabled message', async ({ page }) => {
    await gotoAndHydrate(page, '/admin')
    await expect(page.getByText('The admin overview is disabled. Set the NUXT_ADMIN_PASSWORD environment variable to enable it.', { exact: true })).toBeVisible()
  })
})
