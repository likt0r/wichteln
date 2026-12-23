import { test, expect } from '@playwright/test'
import {
  addMember,
  adminLogin,
  ADMIN_PASSWORD,
  BASE_URL,
  cookieFromSetCookie,
  createGroup,
  deleteMember,
  drawGroup,
  getGroup,
  randomIp,
} from '../helpers'

test.describe('Member management API', () => {
  test('add member by name requires auth @smoke', async ({ request }) => {
    const g = await createGroup(request)
    const noAuth = await addMember(request, g.id, { name: 'Alice' })
    expect(noAuth.status()).toBe(401)

    const wrong = await addMember(request, g.id, { name: 'Alice' }, { token: 'bad' })
    expect(wrong.status()).toBe(401)

    const ok = await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })
    expect(ok.status()).toBe(200)
    const body = await ok.json()
    expect(body.name).toBe('Alice')
    expect(body.groupId).toBe(g.id)
    expect(body.id).toBeTruthy()
  })

  test('GET member returns waiting state then target after draw, 404 for unknown @smoke', async ({ request }) => {
    const g = await createGroup(request)
    const m1 = await (await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })).json()
    await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })

    const before = await request.get(`${BASE_URL}/api/members/${m1.id}`)
    expect(before.status()).toBe(200)
    const beforeBody = await before.json()
    expect(beforeBody.member).toEqual({ id: m1.id, name: 'Alice' })
    expect(beforeBody.group.status).toBe('open')
    expect(beforeBody.target).toBeNull()

    await drawGroup(request, g.id, { token: g.adminToken })

    const after = await request.get(`${BASE_URL}/api/members/${m1.id}`)
    expect(after.status()).toBe(200)
    const afterBody = await after.json()
    expect(afterBody.group.status).toBe('drawn')
    expect(afterBody.target).toEqual({ name: 'Bob' })

    const missing = await request.get(`${BASE_URL}/api/members/does-not-exist`)
    expect(missing.status()).toBe(404)
  })

  test('add member by name works with global admin session', async ({ request }) => {
    const g = await createGroup(request)
    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    expect(login.status()).toBe(200)
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const res = await request.post(`${BASE_URL}/api/groups/${g.id}/members`, {
      data: { name: 'Alice' },
      headers: { Cookie: cookie },
    })
    expect(res.status()).toBe(200)
  })

  test('rejects add member with missing or whitespace-only name', async ({ request }) => {
    const g = await createGroup(request)
    for (const body of [{}, { name: '' }, { name: '   ' }]) {
      const res = await addMember(request, g.id, body, { token: g.adminToken })
      expect(res.status()).toBe(400)
    }
  })

  test('rejects add member to unknown group', async ({ request }) => {
    const res = await addMember(request, 'nope', { name: 'X' })
    expect(res.status()).toBe(404)
  })

  test('cannot add member to drawn group', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })
    const res = await addMember(request, g.id, { name: 'C' }, { token: g.adminToken })
    expect(res.status()).toBe(403)
  })

  test('personId re-add requires auth and rejects duplicate re-add', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    const drawn = await drawGroup(request, g.id, { token: g.adminToken })
    expect(drawn.ok()).toBeTruthy()
    const next = await request.post(`${BASE_URL}/api/groups/${g.id}/next-round`, {
      headers: { Authorization: `Bearer ${g.adminToken}` },
    })
    const nextBody = await next.json()

    // get former participants by removing one and seeing who is former
    const g2 = await getGroup(request, nextBody.id, { token: nextBody.adminToken })
    const g2Body = await g2.json()
    const memberToRemove = g2Body.members[0]
    await deleteMember(request, nextBody.id, memberToRemove.id, { token: nextBody.adminToken })

    const g2After = await (await getGroup(request, nextBody.id, { token: nextBody.adminToken })).json()
    const former = g2After.formerParticipants[0]
    expect(former).toBeTruthy()

    // no auth
    const noAuth = await addMember(request, nextBody.id, { personId: former.personId })
    expect(noAuth.status()).toBe(401)

    // wrong token
    const wrong = await addMember(request, nextBody.id, { personId: former.personId }, { token: 'bad' })
    expect(wrong.status()).toBe(401)

    // correct token
    const ok = await addMember(request, nextBody.id, { personId: former.personId }, { token: nextBody.adminToken })
    expect(ok.status()).toBe(200)

    // duplicate re-add (person already present in this round)
    const dup = await addMember(request, nextBody.id, { personId: former.personId }, { token: nextBody.adminToken })
    expect(dup.status()).toBe(400)
  })

  test('personId must be real former participant of series', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })
    const next = await (await request.post(`${BASE_URL}/api/groups/${g.id}/next-round`, {
      headers: { Authorization: `Bearer ${g.adminToken}` },
    })).json()

    const res = await addMember(request, next.id, { personId: 'not-a-real-person' }, { token: next.adminToken })
    expect(res.status()).toBe(400)
  })

  test('delete member requires auth and works with group token or global admin', async ({ request }) => {
    const g = await createGroup(request)
    const m1 = await (await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })).json()
    const m2 = await (await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })).json()

    const noAuth = await deleteMember(request, g.id, m1.id)
    expect(noAuth.status()).toBe(401)

    const wrong = await deleteMember(request, g.id, m1.id, { token: 'bad' })
    expect(wrong.status()).toBe(401)

    const ok = await deleteMember(request, g.id, m1.id, { token: g.adminToken })
    expect(ok.status()).toBe(200)

    const login = await adminLogin(request, ADMIN_PASSWORD, { xForwardedFor: randomIp() })
    const cookie = cookieFromSetCookie(login.headers()['set-cookie'] ?? null)
    const okAdmin = await deleteMember(request, g.id, m2.id, { adminSessionCookie: cookie })
    expect(okAdmin.status()).toBe(200)

    const gAfter = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    expect(gAfter.members).toHaveLength(0)
  })

  test('cannot delete member from drawn group', async ({ request }) => {
    const g = await createGroup(request)
    const m = await (await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })).json()
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })
    const res = await deleteMember(request, g.id, m.id, { token: g.adminToken })
    expect(res.status()).toBe(403)
  })

  test('delete unknown member returns 404', async ({ request }) => {
    const g = await createGroup(request)
    const res = await deleteMember(request, g.id, 'missing', { token: g.adminToken })
    expect(res.status()).toBe(404)
  })
})
