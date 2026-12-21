import { test, expect } from '@playwright/test'
import {
  addMember,
  adminLogin,
  adminSession,
  ADMIN_PASSWORD,
  BASE_URL,
  cookieFromSetCookie,
  createGroup,
  NOADMIN_BASE_URL,
  randomIp,
} from '../helpers'

test.describe('Global admin API', () => {
  test('session reports disabled on no-admin server', async ({ request }) => {
    const res = await adminSession(request, { baseURL: NOADMIN_BASE_URL })
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.enabled).toBe(false)
    expect(body.authenticated).toBe(false)
  })

  test('login returns 404 on no-admin server', async ({ request }) => {
    const res = await adminLogin(request, 'anything', { baseURL: NOADMIN_BASE_URL, xForwardedFor: randomIp() })
    expect(res.status()).toBe(404)
  })

  test('login fails with wrong password and succeeds with correct one', async ({ request }) => {
    const ip = randomIp()
    const bad = await adminLogin(request, 'wrong', { xForwardedFor: ip })
    expect(bad.status()).toBe(401)

    const ok = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    expect(ok.status()).toBe(200)
    const cookie = cookieFromSetCookie(ok.headers()['set-cookie'] ?? null)
    expect(cookie).toContain('wichteln-admin=')

    const session = await adminSession(request, { cookie })
    const body = await session.json()
    expect(body.enabled).toBe(true)
    expect(body.authenticated).toBe(true)
  })

  test('logout clears session', async ({ request }) => {
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const logout = await request.post(`${BASE_URL}/api/admin/logout`, { headers: { Cookie: cookie } })
    expect(logout.status()).toBe(200)
    // session should now be unauthenticated
    const setCookie = cookieFromSetCookie(logout.headers()['set-cookie'] ?? null)
    const session = await adminSession(request, { cookie: setCookie || cookie })
    const body = await session.json()
    // after logout cookie cleared; either unauth or cookie invalid
    expect(body.authenticated).toBe(false)
  })

  test('admin groups endpoint requires auth', async ({ request }) => {
    const res = await request.get(`${BASE_URL}/api/admin/groups`)
    expect(res.status()).toBe(401)
  })

  test('admin groups endpoint returns groups when authenticated', async ({ request }) => {
    const g = await createGroup(request, `AdminList-${Date.now()}`)
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.get(`${BASE_URL}/api/admin/groups`, { headers: { Cookie: cookie } })
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body)).toBe(true)
    expect(body.some((x: { id: string }) => x.id === g.id)).toBe(true)
  })

  test('admin group detail requires auth and returns details', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    const noAuth = await request.get(`${BASE_URL}/api/admin/groups/${g.id}`)
    expect(noAuth.status()).toBe(401)

    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.get(`${BASE_URL}/api/admin/groups/${g.id}`, { headers: { Cookie: cookie } })
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.id).toBe(g.id)
    expect(body.adminToken).toBe(g.adminToken)
    expect(body.members.length).toBe(1)
  })

  test('5 failed logins lock the IP', async ({ request }) => {
    const ip = randomIp()
    for (let i = 0; i < 5; i++) {
      const res = await adminLogin(request, 'wrong', { xForwardedFor: ip })
      expect(res.status()).toBe(401)
    }
    const locked = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: ip })
    expect(locked.status()).toBe(429)
  })

  test.fixme('lockout should not be bypassable by changing X-Forwarded-For (known gap)', async ({ request }) => {
    const ip = randomIp()
    for (let i = 0; i < 5; i++) {
      await adminLogin(request, 'wrong', { xForwardedFor: ip })
    }
    const differentIp = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    expect(differentIp.status()).toBe(429)
  })
})
