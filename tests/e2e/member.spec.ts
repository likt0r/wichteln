import { test, expect } from '@playwright/test'
import { addMember, createGroup, drawGroup } from '../helpers'
import { gotoAndHydrate, reloadAndHydrate } from './helpers'

test.describe('Member page', () => {
  test('shows waiting before draw, then reveals target after draw @smoke', async ({ page, request }) => {
    const g = await createGroup(request)
    const m1 = await (await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })).json()
    await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })

    await gotoAndHydrate(page, `/m/${m1.id}`)
    await expect(page.getByTestId('member-waiting')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Hello, Alice!', exact: true })).toBeVisible()

    await drawGroup(request, g.id, { token: g.adminToken })

    await gotoAndHydrate(page, `/m/${m1.id}`)
    await expect(page.getByTestId('member-result')).toBeVisible()
    await expect(page.getByTestId('reveal-target')).toHaveCount(0)
    await page.getByTestId('reveal-card').click()
    await expect(page.getByTestId('reveal-target')).toBeVisible()
    await expect(page.getByTestId('reveal-target')).toHaveText('Bob')

    await page.getByTestId('reveal-card').click()
    await expect(page.getByTestId('reveal-target')).toHaveCount(0)

    await reloadAndHydrate(page)
    await expect(page.getByTestId('member-result')).toBeVisible()
    await expect(page.getByTestId('reveal-target')).toHaveCount(0)
    await page.getByTestId('reveal-card').click()
    await expect(page.getByTestId('reveal-target')).toHaveText('Bob')
  })

  test('invalid member id shows error', async ({ page }) => {
    await gotoAndHydrate(page, '/m/not-a-real-member')
    await expect(page.getByTestId('member-invalid')).toBeVisible()
  })
})
