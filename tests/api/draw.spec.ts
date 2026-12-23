import { test, expect } from '@playwright/test'
import {
  addMember,
  adminLogin,
  ADMIN_PASSWORD,
  cookieFromSetCookie,
  createGroup,
  drawGroup,
  getGroup,
  nextRound,
  randomIp,
} from '../helpers'

test.describe('Draw API', () => {
  test('draw requires auth (token or admin session)', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    const res = await drawGroup(request, g.id)
    expect(res.status()).toBe(401)
  })

  test('draw with wrong token is unauthorized', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    const res = await drawGroup(request, g.id, { token: 'wrong' })
    expect(res.status()).toBe(401)
  })

  test('draw with group token succeeds and assigns everyone @smoke', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'C' }, { token: g.adminToken })
    const res = await drawGroup(request, g.id, { token: g.adminToken })
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.success).toBe(true)
    expect(typeof body.repeats).toBe('number')

    const group = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    expect(group.status).toBe('drawn')
    const targets = group.members.map((m: { targetId: string }) => m.targetId)
    expect(new Set(targets).size).toBe(3)
    for (const m of group.members) {
      expect(m.targetId).toBeTruthy()
      expect(m.targetId).not.toBe(m.id)
    }
  })

  test('draw with global admin session succeeds', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    expect(login.status()).toBe(200)
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await drawGroup(request, g.id, { adminSessionCookie: cookie })
    expect(res.status()).toBe(200)
  })

  test('double draw without force returns 400', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    expect((await drawGroup(request, g.id, { token: g.adminToken })).status()).toBe(200)
    const res = await drawGroup(request, g.id, { token: g.adminToken })
    expect(res.status()).toBe(400)
  })

  test('draw with force redraws', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'C' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })
    const res = await drawGroup(request, g.id, { token: g.adminToken, force: true })
    expect(res.status()).toBe(200)
  })

  test('draw with < 2 members returns 400', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    const res = await drawGroup(request, g.id, { token: g.adminToken })
    expect(res.status()).toBe(400)
  })

  test('draw returns 404 for unknown group', async ({ request }) => {
    const res = await drawGroup(request, 'nope', { token: 'x' })
    expect(res.status()).toBe(404)
  })

  test('draw is blocked when next round exists (409)', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })
    const nr = await nextRound(request, g.id, { token: g.adminToken })
    expect(nr.status()).toBe(200)
    const res = await drawGroup(request, g.id, { token: g.adminToken, force: true })
    expect(res.status()).toBe(409)
  })
})
