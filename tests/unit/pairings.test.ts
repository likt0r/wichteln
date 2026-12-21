import { describe, expect, test } from 'bun:test'
import { toChainedPairings } from '../../app/utils/pairings'

describe('toChainedPairings', () => {
  test('orders a single cycle as a chain', () => {
    const members = [
      { id: '1', name: 'A', targetId: '2', target: 'B' },
      { id: '2', name: 'B', targetId: '3', target: 'C' },
      { id: '3', name: 'C', targetId: '1', target: 'A' },
    ]
    expect(toChainedPairings(members)).toEqual([
      { id: '1', giver: 'A', receiver: 'B' },
      { id: '2', giver: 'B', receiver: 'C' },
      { id: '3', giver: 'C', receiver: 'A' },
    ])
  })

  test('handles multiple cycles', () => {
    const members = [
      { id: '1', name: 'A', targetId: '2', target: 'B' },
      { id: '2', name: 'B', targetId: '1', target: 'A' },
      { id: '3', name: 'C', targetId: '4', target: 'D' },
      { id: '4', name: 'D', targetId: '3', target: 'C' },
    ]
    const result = toChainedPairings(members)
    expect(result).toHaveLength(4)
    expect(result.map((p) => p.giver)).toEqual(['A', 'B', 'C', 'D'])
  })

  test('skips members without id or target', () => {
    const members = [
      { id: '1', name: 'A', targetId: '2', target: 'B' },
      { id: '2', name: 'B', targetId: undefined, target: undefined },
      { name: 'NoId', targetId: '1', target: 'A' },
    ]
    expect(toChainedPairings(members)).toEqual([{ id: '1', giver: 'A', receiver: 'B' }])
  })

  test('uses ? when target name missing', () => {
    const members = [{ id: '1', name: 'A', targetId: '2' }]
    expect(toChainedPairings(members)).toEqual([{ id: '1', giver: 'A', receiver: '?' }])
  })

  test('empty input returns empty array', () => {
    expect(toChainedPairings([])).toEqual([])
  })
})
