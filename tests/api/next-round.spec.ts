import { test, expect } from '@playwright/test'
import {
  addMember,
  createGroup,
  drawGroup,
  getGroup,
  nextRound,
} from '../helpers'

test.describe('Next round API', () => {
  test('next-round requires auth', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })
    const res = await nextRound(request, g.id)
    expect(res.status()).toBe(401)
  })

  test('next-round requires drawn group', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    const res = await nextRound(request, g.id, { token: g.adminToken })
    expect(res.status()).toBe(400)
  })

  test('next-round creates new open round with same participants and returns same round on repeat', async ({ request }) => {
    const g = await createGroup(request)
    await addMember(request, g.id, { name: 'A' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'B' }, { token: g.adminToken })
    await addMember(request, g.id, { name: 'C' }, { token: g.adminToken })
    await drawGroup(request, g.id, { token: g.adminToken })

    const res = await nextRound(request, g.id, { token: g.adminToken })
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.id).toBeTruthy()
    expect(body.adminToken).toBeTruthy()
    expect(body.round).toBe(2)
    expect(body.existing).toBe(false)

    const nextGroup = await (await getGroup(request, body.id, { token: body.adminToken })).json()
    expect(nextGroup.status).toBe('open')
    expect(nextGroup.round).toBe(2)
    expect(nextGroup.members).toHaveLength(3)
    expect(nextGroup.members.every((m: { targetId?: string }) => !m.targetId)).toBe(true)
    expect(nextGroup.previousRound.id).toBe(g.id)

    // old round points to next
    const old = await (await getGroup(request, g.id, { token: g.adminToken })).json()
    expect(old.nextRound.id).toBe(body.id)

    // calling again returns same round
    const res2 = await nextRound(request, g.id, { token: g.adminToken })
    const body2 = await res2.json()
    expect(body2.id).toBe(body.id)
    expect(body2.existing).toBe(true)
  })

  test('next-round unknown group 404', async ({ request }) => {
    const res = await nextRound(request, 'nope', { token: 'x' })
    expect(res.status()).toBe(404)
  })
})
