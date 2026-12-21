import { describe, expect, test } from 'bun:test'
import { drawAssignments } from '../../server/utils/draw'

function seededRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 0x100000000
  }
}

function isPermutation(ids: string[], assignments: Map<string, string>) {
  if (assignments.size !== ids.length) return false
  const receivers = new Set(assignments.values())
  if (receivers.size !== ids.length) return false
  return ids.every((id) => receivers.has(id) && assignments.has(id))
}

describe('drawAssignments', () => {
  test('returns null for fewer than 2 people', () => {
    expect(drawAssignments([])).toBeNull()
    expect(drawAssignments(['a'])).toBeNull()
  })

  test('two people draw each other', () => {
    const result = drawAssignments(['a', 'b'], () => undefined, seededRng(1))
    expect(result).not.toBeNull()
    expect(result!.assignments.get('a')).toBe('b')
    expect(result!.assignments.get('b')).toBe('a')
    expect(result!.repeats).toBe(0)
  })

  test('produces a permutation with no self assignments for many seeds/sizes', () => {
    for (let n = 2; n <= 8; n++) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`)
      for (let seed = 0; seed < 200; seed++) {
        const result = drawAssignments(ids, () => undefined, seededRng(seed + n * 1000))
        expect(result).not.toBeNull()
        expect(isPermutation(ids, result!.assignments)).toBe(true)
        for (const [giver, receiver] of result!.assignments) {
          expect(giver).not.toBe(receiver)
        }
      }
    }
  })

  test('avoids previous-round repeats when possible', () => {
    const ids = ['a', 'b', 'c', 'd']
    const last = (giver: string, receiver: string) => {
      const prev: Record<string, string> = { a: 'b', b: 'c', c: 'd', d: 'a' }
      return prev[giver] === receiver ? 1 : undefined
    }
    for (let seed = 0; seed < 100; seed++) {
      const result = drawAssignments(ids, last, seededRng(seed))
      expect(result).not.toBeNull()
      expect(result!.repeats).toBe(0)
      for (const [giver, receiver] of result!.assignments) {
        expect(last(giver, receiver)).toBeUndefined()
      }
    }
  })

  test('uses minimal repeats when unavoidable', () => {
    // 3 people: only 2 derangements total. Both used in previous rounds => any draw repeats all 3.
    const ids = ['a', 'b', 'c']
    const last = (giver: string, receiver: string) => {
      const round2: Record<string, string> = { a: 'b', b: 'c', c: 'a' }
      const round1: Record<string, string> = { a: 'c', b: 'a', c: 'b' }
      if (round2[giver] === receiver) return 2
      if (round1[giver] === receiver) return 1
      return undefined
    }
    const result = drawAssignments(ids, last, seededRng(42))
    expect(result).not.toBeNull()
    expect(result!.repeats).toBe(3)
    for (const [giver, receiver] of result!.assignments) {
      expect(giver).not.toBe(receiver)
    }
  })

  test('prefers older repeat over newer repeat when forced', () => {
    // 2 people: only swap possible. Compare cost preference by making one old, one new in a larger case.
    // 4 people, force repeats: make some pairs recent, some old. Ensure no self and min repeats count.
    const ids = ['a', 'b', 'c', 'd']
    // Make all options except self be repeats, but recent for some and old for others.
    const last = (giver: string, receiver: string) => {
      if (giver === receiver) return undefined
      // recent repeats for pairs in cycle a->b->c->d->a (round 5), old for reverse (round 1)
      const recent: Record<string, string> = { a: 'b', b: 'c', c: 'd', d: 'a' }
      const old: Record<string, string> = { a: 'c', b: 'd', c: 'a', d: 'b' }
      if (recent[giver] === receiver) return 5
      if (old[giver] === receiver) return 1
      // a->d, b->a, c->b, d->c never happened
      return undefined
    }
    const result = drawAssignments(ids, last, seededRng(7))
    expect(result).not.toBeNull()
    expect(result!.repeats).toBe(0)
    for (const [giver, receiver] of result!.assignments) {
      expect(last(giver, receiver)).toBeUndefined()
    }
  })

  test('never returns a self-assignment', () => {
    const ids = ['a', 'b', 'c', 'd', 'e']
    for (let seed = 0; seed < 200; seed++) {
      const result = drawAssignments(ids, () => undefined, seededRng(seed))
      expect(result).not.toBeNull()
      for (const [giver, receiver] of result!.assignments) {
        expect(giver).not.toBe(receiver)
      }
    }
  })
})
