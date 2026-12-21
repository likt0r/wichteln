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
  test('add member by name requires auth', async ({ request }) => {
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

  test('rejects add member with missing name', async ({ request }) => {
    const g = await createGroup(request)
    const res = await addMember(request, g.id, {}, { token: g.adminToken })
    expect(res.status()).toBe(400)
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

  test('personId re-add requires auth (group token)', async ({ request }) => {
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

  test('delete member requires auth and works with group token', async ({ request }) => {
    const g = await createGroup(request)
    const m = await (await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })).json()
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })

    const noAuth = await deleteMember(request, g.id, m.id)
    expect(noAuth.status()).toBe(401)

    const wrong = await deleteMember(request, g.id, m.id, { token: 'bad' })
    expect(wrong.status()).toBe(401)

    const ok = await deleteMember(request, g.id, m.id, { token: g.adminToken })
    expect(ok.status()).toBe(200)

    const gAfter = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    expect(gAfter.members.find((x: { id: string }) => x.id === m.id)).toBeUndefined()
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
