import { test, expect } from '@playwright/test'
import {
  addMember,
  adminLogin,
  ADMIN_PASSWORD,
  BASE_URL,
  cookieFromSetCookie,
  createGroup,
  drawGroup,
  getGroup,
  nextRound,
  randomIp,
} from '../helpers'

test.describe('Admin assignments edit API', () => {
  async function setupDrawnGroup(request: Parameters<typeof createGroup>[0], count = 3) {
    const g = await createGroup(request)
    const names = ['Alice', 'Bob', 'Carol', 'Dave', 'Eve'].slice(0, count)
    for (const name of names) await addMember(request, g.id, { name }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })
    const detail = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    return { g, detail }
  }

  test('requires global admin session', async ({ request }) => {
    const { g, detail } = await setupDrawnGroup(request)
    const assignments = Object.fromEntries(detail.members.map((m: { id: string; targetId: string }) => [m.id, m.targetId]))
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, { data: { assignments } })
    expect(res.status()).toBe(401)
  })

  test('saves valid reassignment', async ({ request }) => {
    const { g, detail } = await setupDrawnGroup(request, 3)
    const ids: string[] = detail.members.map((m: { id: string }) => m.id)
    // rotate assignments: a->b,b->c,c->a becomes a->c,b->a,c->b
    const assignments: Record<string, string> = { [ids[0]]: ids[2], [ids[1]]: ids[0], [ids[2]]: ids[1] }

    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, {
      data: { assignments },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(200)

    const after = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    for (const m of after.members) {
      expect(m.targetId).toBe(assignments[m.id])
    }
  })

  test('rejects self-assignment', async ({ request }) => {
    const { g, detail } = await setupDrawnGroup(request, 3)
    const ids: string[] = detail.members.map((m: { id: string }) => m.id)
    const assignments = { [ids[0]]: ids[0], [ids[1]]: ids[2], [ids[2]]: ids[1] }
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, {
      data: { assignments },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(400)
  })

  test('rejects unknown member id', async ({ request }) => {
    const { g, detail } = await setupDrawnGroup(request, 3)
    const ids: string[] = detail.members.map((m: { id: string }) => m.id)
    const assignments = { [ids[0]]: ids[1], [ids[1]]: ids[2], ['nope']: ids[0] }
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, {
      data: { assignments },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(400)
  })

  test('rejects incomplete assignments', async ({ request }) => {
    const { g, detail } = await setupDrawnGroup(request, 3)
    const ids: string[] = detail.members.map((m: { id: string }) => m.id)
    const assignments = { [ids[0]]: ids[1], [ids[1]]: ids[0] } // missing ids[2]
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, {
      data: { assignments },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(400)
  })

  test('rejects duplicate receivers', async ({ request }) => {
    const { g, detail } = await setupDrawnGroup(request, 3)
    const ids: string[] = detail.members.map((m: { id: string }) => m.id)
    const assignments = { [ids[0]]: ids[1], [ids[1]]: ids[1], [ids[2]]: ids[0] }
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, {
      data: { assignments },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(400)
  })

  test('rejects array body for assignments', async ({ request }) => {
    const { g } = await setupDrawnGroup(request, 3)
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, {
      data: { assignments: [] },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(400)
  })

  test('rejects assignments for open (undrawn) group', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    const detail = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    const ids = detail.members.map((m: { id: string }) => m.id)
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, {
      data: { assignments: { [ids[0]]: ids[1], [ids[1]]: ids[0] } },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(400)
  })

  test('rejects edit when next round exists (409)', async ({ request }) => {
    const { g, detail } = await setupDrawnGroup(request, 3)
    await nextRound(request, g.id, { token: g.adminToken })
    const ids: string[] = detail.members.map((m: { id: string }) => m.id)
    const assignments = { [ids[0]]: ids[2], [ids[1]]: ids[0], [ids[2]]: ids[1] }
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.put(`${BASE_URL}/api/admin/groups/${g.id}/assignments`, {
      data: { assignments },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(409)
  })
})
