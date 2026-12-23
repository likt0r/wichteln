import { test, expect, type Page } from '@playwright/test'
import { addMember, createGroup, drawGroup, getGroup, uniqueName } from '../helpers'
import { fillByTestId, gotoAndHydrate, reloadAndHydrate } from './helpers'

async function goToAdmin(page: Page, groupId: string, token: string) {
  await gotoAndHydrate(page, `/groups/${groupId}?token=${token}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

async function addMemberViaUi(page: Page, name: string) {
  await fillByTestId(page, 'add-member-input', name)
  await page.getByTestId('add-member-submit').click()
  await expect(page.getByTestId('member-row').filter({ hasText: name })).toBeVisible()
}

test.describe('Group admin flow', () => {
  test('add members, remove with confirmation (cancel, Escape, confirm), draw button appears at 2', async ({ page, request }) => {
    const g = await createGroup(request, uniqueName('Party'))
    await goToAdmin(page, g.id, g.adminToken)

    await expect(page.getByTestId('start-draw')).toHaveCount(0)
    await addMemberViaUi(page, 'Alice')
    await expect(page.getByTestId('start-draw')).toHaveCount(0)
    await addMemberViaUi(page, 'Bob')
    await expect(page.getByTestId('start-draw')).toBeVisible()

    // Dismiss via cancel button
    const bobRow = page.getByTestId('member-row').filter({ hasText: 'Bob' })
    await bobRow.getByTestId('member-remove').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByTestId('confirm-cancel').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(bobRow).toBeVisible()

    // Dismiss via Escape key (must resolve confirm promise so subsequent removal works)
    await bobRow.getByTestId('member-remove').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(bobRow).toBeVisible()

    // Confirm removal and verify persistence across reload
    await bobRow.getByTestId('member-remove').click()
    await page.getByTestId('confirm-ok').click()
    await expect(bobRow).toHaveCount(0)
    await expect(page.getByTestId('start-draw')).toHaveCount(0)

    await reloadAndHydrate(page)
    await expect(page.getByTestId('member-row')).toHaveCount(1)
    await expect(page.getByTestId('member-row').filter({ hasText: 'Alice' })).toBeVisible()
  })

  test('draw produces assignments, results toggle shows pairs and persists across reload @smoke', async ({ page, request }) => {
    const g = await createGroup(request, uniqueName('Draw'))
    await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Carol' }, { token: g.adminToken })

    await goToAdmin(page, g.id, g.adminToken)
    await page.getByTestId('start-draw').click()
    await page.getByTestId('confirm-ok').click()

    await expect(page.getByTestId('group-status')).toHaveText('Drawn')
    await expect(page.getByTestId('toggle-results')).toBeVisible()
    await expect(page.getByTestId('results-list')).toHaveCount(0)

    await page.getByTestId('toggle-results').click()
    await expect(page.getByTestId('results-list')).toBeVisible()
    const rows = page.getByTestId('result-row')
    await expect(rows).toHaveCount(3)

    const texts = await rows.allTextContents()
    for (const name of ['Alice', 'Bob', 'Carol']) {
      expect(texts.filter((t) => t.includes(name)).length).toBe(2) // once as giver, once as receiver
    }

    await reloadAndHydrate(page)
    await expect(page.getByTestId('group-status')).toHaveText('Drawn')
    await page.getByTestId('toggle-results').click()
    await expect(page.getByTestId('result-row')).toHaveCount(3)

    const detail = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    const memberIds = detail.members.map((m: { id: string }) => m.id).sort()
    const targets = detail.members.map((m: { targetId: string }) => m.targetId).sort()
    expect(targets).toEqual(memberIds)
    for (const m of detail.members) {
      expect(m.targetId).toBeTruthy()
      expect(m.targetId).not.toBe(m.id)
    }
  })

  test('public group view hides admin area and member links', async ({ page, request }) => {
    const g = await createGroup(request, uniqueName('Public'))
    await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })

    await gotoAndHydrate(page, `/groups/${g.id}`)
    await expect(page.getByRole('heading', { name: g.name, exact: true })).toBeVisible()
    await expect(page.getByTestId('group-admin-area')).toHaveCount(0)
    await expect(page.getByTestId('member-copy-link')).toHaveCount(0)
    await expect(page.getByTestId('add-member-input')).toHaveCount(0)
  })

  test('unknown group shows not-found message', async ({ page }) => {
    await gotoAndHydrate(page, '/groups/nonexistent-group-id')
    await expect(page.getByTestId('group-not-found')).toBeVisible()
  })

  test('force redraw works while no next round exists', async ({ page, request }) => {
    const g = await createGroup(request, uniqueName('Redraw'))
    await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Carol' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })

    await goToAdmin(page, g.id, g.adminToken)
    await expect(page.getByTestId('redraw')).toBeVisible()
    await page.getByTestId('redraw').click()
    await page.getByTestId('confirm-ok').click()
    await expect(page.getByTestId('group-status')).toHaveText('Drawn')

    const detail = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    expect(detail.status).toBe('drawn')
    expect(detail.members.every((m: { targetId: string }) => !!m.targetId)).toBe(true)
  })
})
