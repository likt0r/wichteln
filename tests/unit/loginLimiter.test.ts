import { describe, expect, test } from 'bun:test'
import { LoginLimiter } from '../../server/utils/loginLimiter'

describe('LoginLimiter', () => {
  test('locks per IP after limit within window', () => {
    const clock = { now: 0 }
    const limiter = new LoginLimiter({
      perIpLimit: 5,
      perIpWindowMs: 1000,
      globalLimit: 100,
      globalWindowMs: 1000,
      maxEntries: 100,
      now: () => clock.now,
    })
    for (let i = 0; i < 5; i++) limiter.recordFailure('1.1.1.1')
    expect(limiter.isLocked('1.1.1.1')).toBe(true)
    expect(limiter.isLocked('2.2.2.2')).toBe(false)
  })

  test('per-IP lock expires after window', () => {
    const clock = { now: 0 }
    const limiter = new LoginLimiter({
      perIpLimit: 2,
      perIpWindowMs: 100,
      globalLimit: 100,
      globalWindowMs: 1000,
      maxEntries: 100,
      now: () => clock.now,
    })
    limiter.recordFailure('1.1.1.1')
    limiter.recordFailure('1.1.1.1')
    expect(limiter.isLocked('1.1.1.1')).toBe(true)
    clock.now = 101
    expect(limiter.isLocked('1.1.1.1')).toBe(false)
  })

  test('resetIp clears only that IP counter (global remains)', () => {
    const clock = { now: 0 }
    const limiter = new LoginLimiter({
      perIpLimit: 2,
      perIpWindowMs: 1000,
      globalLimit: 100,
      globalWindowMs: 1000,
      maxEntries: 100,
      now: () => clock.now,
    })
    limiter.recordFailure('1.1.1.1')
    limiter.recordFailure('1.1.1.1')
    expect(limiter.isLocked('1.1.1.1')).toBe(true)
    limiter.resetIp('1.1.1.1')
    expect(limiter.isLocked('1.1.1.1')).toBe(false)
    expect(limiter.globalCount).toBe(2)
  })

  test('global backstop locks all IPs when threshold reached', () => {
    const clock = { now: 0 }
    const limiter = new LoginLimiter({
      perIpLimit: 100,
      perIpWindowMs: 1000,
      globalLimit: 3,
      globalWindowMs: 1000,
      maxEntries: 100,
      now: () => clock.now,
    })
    limiter.recordFailure('1.1.1.1')
    limiter.recordFailure('2.2.2.2')
    expect(limiter.isLocked('9.9.9.9')).toBe(false)
    limiter.recordFailure('3.3.3.3')
    expect(limiter.isLocked('9.9.9.9')).toBe(true)
    expect(limiter.isLocked('1.1.1.1')).toBe(true)
  })

  test('global backstop window expires', () => {
    const clock = { now: 0 }
    const limiter = new LoginLimiter({
      perIpLimit: 100,
      perIpWindowMs: 1000,
      globalLimit: 2,
      globalWindowMs: 100,
      maxEntries: 100,
      now: () => clock.now,
    })
    limiter.recordFailure('1.1.1.1')
    limiter.recordFailure('2.2.2.2')
    expect(limiter.isLocked('9.9.9.9')).toBe(true)
    clock.now = 101
    expect(limiter.isLocked('9.9.9.9')).toBe(false)
  })

  test('prunes expired entries and caps map size', () => {
    const clock = { now: 0 }
    const limiter = new LoginLimiter({
      perIpLimit: 100,
      perIpWindowMs: 10,
      globalLimit: 100000,
      globalWindowMs: 100000,
      maxEntries: 3,
      now: () => clock.now,
    })
    limiter.recordFailure('1.1.1.1')
    clock.now = 1
    limiter.recordFailure('2.2.2.2')
    clock.now = 2
    limiter.recordFailure('3.3.3.3')
    expect(limiter.size).toBe(3)
    clock.now = 3
    limiter.recordFailure('4.4.4.4')
    expect(limiter.size).toBe(3) // capped, oldest evicted
    expect(limiter.isLocked('1.1.1.1')).toBe(false)
  })

  test('expired entries are pruned on write', () => {
    const clock = { now: 0 }
    const limiter = new LoginLimiter({
      perIpLimit: 100,
      perIpWindowMs: 10,
      globalLimit: 100000,
      globalWindowMs: 100000,
      maxEntries: 100,
      now: () => clock.now,
    })
    limiter.recordFailure('1.1.1.1')
    clock.now = 20
    limiter.recordFailure('2.2.2.2')
    expect(limiter.size).toBe(1)
  })
})
