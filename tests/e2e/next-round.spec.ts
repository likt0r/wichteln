import { test, expect, type Page } from '@playwright/test'
import { addMember, createGroup, deleteMember, drawGroup, getGroup, nextRound, uniqueName } from '../helpers'
import { gotoAndHydrate, reloadAndHydrate, visibleToasts } from './helpers'

async function goToAdmin(page: Page, groupId: string, token: string) {
  await gotoAndHydrate(page, `/groups/${groupId}?token=${token}`)
}

test.describe('Next round flow', () => {
  test('starts next round, keeps participants, links rounds, old round shows go-to-next', async ({ page, request }) => {
    const g = await createGroup(request, uniqueName('Series'))
    await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Carol' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })

    await goToAdmin(page, g.id, g.adminToken)
    await page.getByTestId('start-next-round').click()
    await expect(page.getByTestId('confirm-ok')).toBeVisible()
    await page.getByTestId('confirm-ok').click()

    await expect(page).toHaveURL(/\/groups\/[A-Za-z0-9]+\?token=/)
    await expect(page.getByTestId('group-round')).toHaveText('Round 2')
    await expect(page.getByTestId('group-status')).toHaveText('Open')
    await expect(page.getByTestId('member-row')).toHaveCount(3)
    for (const name of ['Alice', 'Bob', 'Carol']) {
      await expect(page.getByTestId('member-row').getByText(name, { exact: true })).toHaveCount(1)
    }

    await reloadAndHydrate(page)
    await expect(page.getByTestId('group-round')).toHaveText('Round 2')
    await expect(page.getByTestId('member-row')).toHaveCount(3)

    await page.getByRole('link', { name: 'Back to round 1' }).click()
    await expect(page).toHaveURL(new RegExp(`/groups/${g.id}\\?token=`))
    await expect(page.getByTestId('goto-next-round')).toBeVisible()
    await expect(page.getByTestId('redraw')).toHaveCount(0)
  })

  test('former participant can be added back on next round and draw avoids repeats where possible', async ({ page, request }) => {
    const g = await createGroup(request, uniqueName('Series4'))
    for (const name of ['A', 'B', 'C', 'D']) {
      await addMember(request, g.id, { name }, { token: g.adminToken })
    }
    const draw1 = await drawGroup(request, g.id, { token: g.adminToken })
    expect(draw1.ok()).toBeTruthy()
    const nr = await (await nextRound(request, g.id, { token: g.adminToken })).json()

    const nrGroup = await (await getGroup(request, nr.id, { token: nr.adminToken })).json()
    const toRemove = nrGroup.members.find((m: { name: string }) => m.name === 'D')
    const del = await deleteMember(request, nr.id, toRemove.id, { token: nr.adminToken })
    expect(del.ok()).toBeTruthy()

    await goToAdmin(page, nr.id, nr.adminToken)
    await expect(page.getByText('Former participants', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'D', exact: true }).click()
    await expect(page.getByTestId('member-row').filter({ hasText: 'D' })).toBeVisible()

    await page.getByTestId('start-draw').click()
    await page.getByTestId('confirm-ok').click()
    await expect(page.getByTestId('group-status')).toHaveText('Drawn')

    await reloadAndHydrate(page)
    await expect(page.getByTestId('group-status')).toHaveText('Drawn')

    const round2 = await (await getGroup(request, nr.id, { token: nr.adminToken })).json()
    const round1 = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    const r1ByName = new Map<string, string>(round1.members.map((m: { name: string; target: string }) => [m.name, m.target]))
    for (const m of round2.members) {
      expect(m.target).not.toBe(m.name)
      expect(m.target).not.toBe(r1ByName.get(m.name))
    }
  })

  test('unavoidable repeats show repeat badge and toast mentions repeats', async ({ page, request }) => {
    const g = await createGroup(request, uniqueName('Repeat2'))
    await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })

    const nr = await (await nextRound(request, g.id, { token: g.adminToken })).json()
    await goToAdmin(page, nr.id, nr.adminToken)
    await page.getByTestId('start-draw').click()
    await page.getByTestId('confirm-ok').click()

    await expect(page.getByTestId('group-status')).toHaveText('Drawn')
    await expect(
      visibleToasts(page).filter({ hasText: /repeat\(s\) could not be avoided/i }),
    ).toBeVisible()

    await page.getByTestId('toggle-results').click()
    await expect(page.getByTestId('results-list')).toBeVisible()
    await expect(page.getByTestId('repeat-badge')).toHaveCount(2)
    await expect(page.getByTestId('repeat-badge').filter({ hasText: 'already in round 1' })).toHaveCount(2)
  })
})
