import { test, expect } from '@playwright/test'
import {
  addMember,
  BASE_URL,
  createGroup,
  drawGroup,
  getGroup,
} from '../helpers'

test.describe('Group creation and public access', () => {
  test('creates group and returns id+adminToken @smoke', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/groups`, { data: { name: '  My Group  ' } })
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.id).toBeTruthy()
    expect(body.adminToken).toBeTruthy()
    expect(body.name).toBe('My Group')
  })

  test('rejects missing, empty, or whitespace-only name', async ({ request }) => {
    for (const data of [{}, { name: '' }, { name: '   ' }, { name: 123 }]) {
      const res = await request.post(`${BASE_URL}/api/groups`, { data })
      expect(res.status()).toBe(400)
    }
    const noBody = await request.post(`${BASE_URL}/api/groups`)
    expect(noBody.status()).toBe(400)
  })

  test('GET group without token does not leak IDs/targets/adminToken @smoke', async ({ request }) => {
    const g = await createGroup(request)
    const m1 = await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })
    const m2 = await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })
    expect(m1.ok()).toBeTruthy()
    expect(m2.ok()).toBeTruthy()
    await drawGroup(request, g.id, { token: g.adminToken })

    const res = await getGroup(request, g.id)
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.isAdmin).toBe(false)
    expect(body.adminToken).toBeUndefined()
    expect(body.previousRound).toBeNull()
    expect(body.nextRound).toBeNull()
    for (const m of body.members) {
      expect(m.id).toBeUndefined()
      expect(m.targetId).toBeUndefined()
      expect(m.target).toBeUndefined()
      expect(m.name).toBeTruthy()
      expect(m.hasDrawn).toBe(true)
    }
  })

  test('GET group with correct token exposes admin fields', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'Alice' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'Bob' }, { token: g.adminToken })
    const res = await getGroup(request, g.id, { token: g.adminToken })
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.isAdmin).toBe(true)
    expect(body.members[0].id).toBeTruthy()
  })

  test('GET group with wrong token is not admin', async ({ request }) => {
    const g = await createGroup(request)
    const res = await getGroup(request, g.id, { token: 'wrong-token' })
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.isAdmin).toBe(false)
  })

  test('unknown group returns 404', async ({ request }) => {
    const res = await getGroup(request, 'does-not-exist')
    expect(res.status()).toBe(404)
  })
})
