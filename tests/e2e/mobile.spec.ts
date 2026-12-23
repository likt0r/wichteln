import { test, expect, type Page } from '@playwright/test'
import { getGroup, uniqueName } from '../helpers'
import { fillByTestId, gotoAndHydrate, reloadAndHydrate } from './helpers'

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
}

test.describe('Mobile UI flows', () => {
  test('create group, add members, draw, and reveal without horizontal overflow @smoke', async ({ page, request }) => {
    await gotoAndHydrate(page, '/')
    await expectNoHorizontalOverflow(page)

    const groupName = uniqueName('MobileXmas')
    await fillByTestId(page, 'home-group-name', groupName)
    await page.getByTestId('home-create-group').click()

    await expect(page).toHaveURL(/\/groups\/([A-Za-z0-9]+)\?token=/)
    const currentUrl = new URL(page.url())
    const groupId = currentUrl.pathname.split('/').pop()!
    const token = currentUrl.searchParams.get('token')!

    await expect(page.getByRole('heading', { name: groupName, exact: true })).toBeVisible()
    await expectNoHorizontalOverflow(page)

    for (const memberName of ['Alice', 'Bob', 'Constantinople-Superlongname']) {
      await fillByTestId(page, 'add-member-input', memberName)
      await page.getByTestId('add-member-submit').click()
      await expect(page.getByTestId('member-row').filter({ hasText: memberName })).toBeVisible()
    }
    await expectNoHorizontalOverflow(page)

    await page.getByTestId('start-draw').click()
    await page.getByTestId('confirm-ok').click()
    await expect(page.getByTestId('group-status')).toHaveText('Drawn')

    await page.getByTestId('toggle-results').click()
    await expect(page.getByTestId('result-row')).toHaveCount(3)
    await expectNoHorizontalOverflow(page)

    // Verify persistence after reload
    await reloadAndHydrate(page)
    await expect(page.getByTestId('group-status')).toHaveText('Drawn')
    await expect(page.getByTestId('member-row')).toHaveCount(3)

    // Visit a member's reveal link on mobile
    const detail = await (await getGroup(request, groupId, { token })).json()
    const alice = detail.members.find((m: { name: string }) => m.name === 'Alice')
    await gotoAndHydrate(page, `/m/${alice.id}`)
    await expect(page.getByTestId('member-result')).toBeVisible()
    await expectNoHorizontalOverflow(page)

    await page.getByTestId('reveal-card').click()
    await expect(page.getByTestId('reveal-target')).toHaveText(alice.target)
    await expectNoHorizontalOverflow(page)
  })

  test('language switch works on mobile and persists after reload', async ({ page }) => {
    await gotoAndHydrate(page, '/')
    const trigger = page.getByTestId('locale-select')
    await expect(trigger).toBeVisible()
    await trigger.click()
    await page.getByRole('option', { name: /Deutsch/i }).click()
    await expect(page.getByTestId('home-create-group')).toContainText('Gruppe erstellen')

    await reloadAndHydrate(page)
    await expect(page.getByTestId('locale-select')).toContainText('Deutsch')
    await expectNoHorizontalOverflow(page)
  })
})
