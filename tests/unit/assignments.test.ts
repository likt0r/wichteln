import { describe, expect, test } from 'bun:test'
import { assignReceiver, selfAssigned, swapReceivers, type Assignments } from '../../app/utils/assignments'

describe('swapReceivers', () => {
  test('swaps receivers of two givers', () => {
    const a: Assignments = { a: 'b', b: 'c', c: 'a' }
    expect(swapReceivers(a, 'a', 'b')).toEqual({ a: 'c', b: 'b', c: 'a' })
  })

  test('no-op when same giver', () => {
    const a: Assignments = { a: 'b', b: 'a' }
    expect(swapReceivers(a, 'a', 'a')).toEqual(a)
  })

  test('preserves permutation property (set of receivers)', () => {
    const a: Assignments = { a: 'b', b: 'c', c: 'd', d: 'a' }
    const swapped = swapReceivers(a, 'a', 'c')
    expect(Object.values(swapped).sort()).toEqual(Object.values(a).sort())
  })
})

describe('assignReceiver', () => {
  test('assigns receiver to giver by swapping with previous owner', () => {
    const a: Assignments = { a: 'b', b: 'c', c: 'a' }
    // give c to a; c was owned by b, so a and b swap
    expect(assignReceiver(a, 'a', 'c')).toEqual({ a: 'c', b: 'b', c: 'a' })
  })

  test('returns original when receiver not found', () => {
    const a: Assignments = { a: 'b', b: 'a' }
    expect(assignReceiver(a, 'a', 'z')).toEqual(a)
  })
})

describe('selfAssigned', () => {
  test('returns givers assigned to themselves', () => {
    expect(selfAssigned({ a: 'a', b: 'c', c: 'b' })).toEqual(['a'])
  })

  test('returns empty array when no self assignments', () => {
    expect(selfAssigned({ a: 'b', b: 'a' })).toEqual([])
  })

  test('returns all when all self-assigned', () => {
    expect(selfAssigned({ a: 'a', b: 'b' }).sort()).toEqual(['a', 'b'])
  })
})
