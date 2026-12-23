import { test, expect } from '@playwright/test'
import {
  addMember,
  ADMIN_PASSWORD,
  BASE_URL,
  createGroup,
  drawGroup,
  nextRound,
  NOADMIN_BASE_URL,
  randomIp,
  uniqueName,
} from '../helpers'
import { fillByTestId, gotoAndHydrate, reloadAndHydrate, visibleToasts } from './helpers'

async function loginContext(browser: import('@playwright/test').Browser, ip = randomIp()) {
  const context = await browser.newContext({ baseURL: BASE_URL, locale: 'en-US', extraHTTPHeaders: { 'X-Forwarded-For': ip } })
  const page = await context.newPage()
  const res = await page.request.post(`${BASE_URL}/api/admin/login`, {
    data: { password: ADMIN_PASSWORD },
    headers: { 'X-Forwarded-For': ip },
  })
  expect(res.status()).toBe(200)
  return { context, page }
}

async function readAssignmentsFromApi(page: import('@playwright/test').Page, groupId: string) {
  const res = await page.request.get(`/api/admin/groups/${groupId}`)
  expect(res.ok()).toBeTruthy()
  const body = await res.json()
  return Object.fromEntries(body.members.map((m: { name: string; target: string }) => [m.name, m.target])) as Record<string, string>
}

test.describe('Global admin UI', () => {
  test('admin disabled on no-admin server', async ({ browser }) => {
    const context = await browser.newContext({ baseURL: NOADMIN_BASE_URL, locale: 'en-US' })
    const page = await context.newPage()
    await gotoAndHydrate(page, '/admin')
    await expect(page.getByTestId('admin-disabled')).toBeVisible()
    await context.close()
  })

  test('wrong password shows error, correct login persists across reload, logout works @smoke', async ({ browser, request }) => {
    const g = await createGroup(request, uniqueName('AdminVisible'))
    const ip = randomIp()
    const context = await browser.newContext({ baseURL: BASE_URL, locale: 'en-US', extraHTTPHeaders: { 'X-Forwarded-For': ip } })
    const page = await context.newPage()

    await gotoAndHydrate(page, '/admin')
    await fillByTestId(page, 'admin-password', 'wrong-password')
    await page.getByTestId('admin-login-submit').click()
    await expect(page.getByTestId('admin-login-error')).toBeVisible()

    await fillByTestId(page, 'admin-password', ADMIN_PASSWORD)
    await page.getByTestId('admin-login-submit').click()
    await expect(page.getByTestId('admin-groups-search')).toBeVisible({ timeout: 15000 })
    await expect(page.getByTestId('admin-groups-table')).toContainText(g.name)

    // Session persists across full page reload
    await reloadAndHydrate(page)
    await expect(page.getByTestId('admin-groups-search')).toBeVisible()
    await expect(page.getByTestId('admin-groups-table')).toContainText(g.name)

    await fillByTestId(page, 'admin-groups-search', 'definitely-not-present-zzz')
    await expect(page.getByTestId('admin-group-row')).toHaveCount(0)
    await fillByTestId(page, 'admin-groups-search', g.name)
    await expect(page.getByTestId('admin-group-row').filter({ hasText: g.name })).toHaveCount(1)

    await page.getByTestId('admin-logout').click()
    await expect(page.getByTestId('admin-password')).toBeVisible()

    await gotoAndHydrate(page, `/admin/groups/${g.id}`)
    await expect(page).toHaveURL(/\/admin$/)

    await context.close()
  })

  test('admin can edit drawn assignments via UI and save persists', async ({ browser, request }) => {
    const g = await createGroup(request, uniqueName('EditDraw'))
    const names = ['Alice', 'Bob', 'Carol', 'Dave']
    for (const name of names) {
      await addMember(request, g.id, { name }, { token: g.adminToken })
    }
    await drawGroup(request, g.id, { token: g.adminToken })

    const { context, page } = await loginContext(browser, randomIp())

    // Set a known 4-cycle (Alice->Bob->Carol->Dave->Alice) via API for deterministic UI assertions.
    const detailRes = await page.request.get(`/api/admin/groups/${g.id}`)
    expect(detailRes.ok()).toBeTruthy()
    const detail = await detailRes.json()
    const idByName = Object.fromEntries(detail.members.map((m: { id: string; name: string }) => [m.name, m.id])) as Record<string, string>
    const fixed = {
      [idByName.Alice]: idByName.Bob,
      [idByName.Bob]: idByName.Carol,
      [idByName.Carol]: idByName.Dave,
      [idByName.Dave]: idByName.Alice,
    }
    const put = await page.request.put(`/api/admin/groups/${g.id}/assignments`, { data: { assignments: fixed } })
    expect(put.ok()).toBeTruthy()

    await gotoAndHydrate(page, `/admin/groups/${g.id}`)
    await expect(page.getByTestId('admin-member-row')).toHaveCount(4)

    const getRow = (name: string) =>
      page.getByTestId('admin-member-row').filter({
        has: page.getByTestId('admin-row-giver').filter({ hasText: new RegExp(`^${name}$`) }),
      })
    const readReceiver = async (giver: string) => (await getRow(giver).getByRole('combobox').innerText()).trim()

    await expect.poll(() => readReceiver('Alice')).toBe('Bob')
    await expect.poll(() => readReceiver('Bob')).toBe('Carol')
    await expect.poll(() => readReceiver('Carol')).toBe('Dave')
    await expect.poll(() => readReceiver('Dave')).toBe('Alice')

    // Change Alice's receiver from Bob to Carol via the UI select.
    // assignReceiver(Alice, Carol): Carol's current giver is Bob, so swap Alice/Bob =>
    // Alice->Carol, Bob->Bob (self!), Carol->Dave, Dave->Alice. That creates a self-assignment (Bob).
    await getRow('Alice').getByRole('combobox').click()
    await page.getByRole('option', { name: 'Carol', exact: true }).click()

    await expect(getRow('Alice').getByTestId('admin-row-changed')).toBeVisible()
    await expect(getRow('Bob').getByTestId('admin-self-assigned')).toBeVisible()
    await expect(page.getByTestId('admin-save-assignments')).toBeDisabled()

    await page.getByTestId('admin-reset-assignments').click()
    await expect(page.getByTestId('admin-save-assignments')).toHaveCount(0)
    await expect.poll(() => readReceiver('Alice')).toBe('Bob')

    // Valid swap via UI: set Alice to Dave (Carol's receiver). swap(Alice,Carol): Alice->Dave, Carol->Bob, Bob->Carol, Dave->Alice.
    await getRow('Alice').getByRole('combobox').click()
    await page.getByRole('option', { name: 'Dave', exact: true }).click()
    await expect(page.getByTestId('admin-save-assignments')).toBeEnabled()
    await expect(page.getByTestId('admin-self-assigned')).toHaveCount(0)

    await page.getByTestId('admin-save-assignments').click()
    await expect(visibleToasts(page).filter({ hasText: 'Draw saved' })).toBeVisible()

    await reloadAndHydrate(page)
    await expect(page.getByTestId('admin-member-row')).toHaveCount(4)
    await expect.poll(() => readReceiver('Alice')).toBe('Dave')
    await expect.poll(() => readReceiver('Bob')).toBe('Carol')
    await expect.poll(() => readReceiver('Carol')).toBe('Bob')
    await expect.poll(() => readReceiver('Dave')).toBe('Alice')

    expect(await readAssignmentsFromApi(page, g.id)).toEqual({
      Alice: 'Dave',
      Bob: 'Carol',
      Carol: 'Bob',
      Dave: 'Alice',
    })

    // Drag & drop: swap Alice and Bob receivers.
    // Current: Alice->Dave, Bob->Carol, Carol->Bob, Dave->Alice
    // swap(Alice,Bob) => Alice->Carol, Bob->Dave, Carol->Bob, Dave->Alice (valid)
    await getRow('Alice').getByTestId('admin-drag-handle').dragTo(getRow('Bob'))
    await expect.poll(() => readReceiver('Alice')).toBe('Carol')
    await expect.poll(() => readReceiver('Bob')).toBe('Dave')
    await expect.poll(() => readReceiver('Carol')).toBe('Bob')
    await expect.poll(() => readReceiver('Dave')).toBe('Alice')
    await page.getByTestId('admin-reset-assignments').click()
    await expect.poll(() => readReceiver('Alice')).toBe('Dave')

    await context.close()
  })

  test('drawn round with next round is not editable', async ({ browser, request }) => {
    const g = await createGroup(request, uniqueName('Locked'))
    for (const name of ['Alice', 'Bob', 'Carol']) {
      await addMember(request, g.id, { name }, { token: g.adminToken })
    }
    await drawGroup(request, g.id, { token: g.adminToken })
    await nextRound(request, g.id, { token: g.adminToken })

    const { context, page } = await loginContext(browser, randomIp())
    await gotoAndHydrate(page, `/admin/groups/${g.id}`)
    await expect(page.getByTestId('admin-member-row')).toHaveCount(3)
    await expect(page.getByRole('combobox')).toHaveCount(0)
    await expect(page.getByTestId('admin-save-assignments')).toHaveCount(0)
    await context.close()
  })

  test('admin can manage open round (add, remove, draw, start next round)', async ({ browser, request }) => {
    const g = await createGroup(request, uniqueName('AdminManage'))
    for (const name of ['Alice', 'Bob', 'Carol']) {
      await addMember(request, g.id, { name }, { token: g.adminToken })
    }
    await drawGroup(request, g.id, { token: g.adminToken })
    const nr = await (await nextRound(request, g.id, { token: g.adminToken })).json()

    const { context, page } = await loginContext(browser, randomIp())
    await gotoAndHydrate(page, `/admin/groups/${nr.id}`)
    await expect(page.getByRole('heading', { name: g.name, exact: true })).toBeVisible()
    await expect(page.getByTestId('admin-member-row')).toHaveCount(3)

    const carolRow = page.getByTestId('admin-member-row').filter({ hasText: 'Carol' })
    await carolRow.getByTestId('admin-remove-member').click()
    await expect(page.getByTestId('admin-confirm-ok')).toBeVisible()
    await page.getByTestId('admin-confirm-ok').click()
    await expect(page.getByTestId('admin-member-row').filter({ hasText: 'Carol' })).toHaveCount(0)

    await expect(page.getByRole('button', { name: 'Carol', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Carol', exact: true }).click()
    await expect(page.getByTestId('admin-member-row').filter({ hasText: 'Carol' })).toHaveCount(1)

    await fillByTestId(page, 'admin-add-member-input', 'Dave')
    await page.getByTestId('admin-add-member-submit').click()
    await expect(page.getByTestId('admin-member-row').filter({ hasText: 'Dave' })).toHaveCount(1)
    await expect(page.getByTestId('admin-member-row')).toHaveCount(4)

    await reloadAndHydrate(page)
    await expect(page.getByTestId('admin-member-row')).toHaveCount(4)

    await page.getByTestId('admin-start-draw').click()
    await expect(page.getByTestId('admin-confirm-ok')).toBeVisible()
    await page.getByTestId('admin-confirm-ok').click()
    await expect(page.getByText('Drawn', { exact: true })).toBeVisible()

    await page.getByTestId('admin-start-next-round').click()
    await expect(page).toHaveURL(/\/admin\/groups\//)
    await expect(page.getByText('Round 3', { exact: true })).toBeVisible()

    await context.close()
  })
})
