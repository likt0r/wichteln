import { describe, expect, test } from 'bun:test'
import { clientIp } from '../../server/utils/clientIp'

describe('clientIp', () => {
  test('hops 0 ignores XFF and uses remote address', () => {
    expect(clientIp('1.2.3.4', '10.0.0.1', 0)).toBe('10.0.0.1')
    expect(clientIp('spoofed, real', '10.0.0.1', 0)).toBe('10.0.0.1')
  })

  test('hops 0 falls back to unknown when remote missing', () => {
    expect(clientIp('1.2.3.4', undefined, 0)).toBe('unknown')
    expect(clientIp('1.2.3.4', '', 0)).toBe('unknown')
  })

  test('hops 1 takes rightmost XFF entry', () => {
    expect(clientIp('203.0.113.9', '10.0.0.1', 1)).toBe('203.0.113.9')
    expect(clientIp('spoofed, 203.0.113.9', '10.0.0.1', 1)).toBe('203.0.113.9')
  })

  test('hops 2 takes second from right (client before trusted proxy append)', () => {
    // client=203.0.113.9, proxy1 appended it, proxy2 appended proxy1 addr
    expect(clientIp('203.0.113.9, 10.0.0.2', '10.0.0.3', 2)).toBe('203.0.113.9')
    // spoofed leftmost ignored
    expect(clientIp('666.666.666.666, 203.0.113.9, 10.0.0.2', '10.0.0.3', 2)).toBe('203.0.113.9')
  })

  test('fewer entries than hops uses leftmost available', () => {
    expect(clientIp('203.0.113.9', '10.0.0.1', 2)).toBe('203.0.113.9')
    expect(clientIp('203.0.113.9', '10.0.0.1', 5)).toBe('203.0.113.9')
  })

  test('empty/missing XFF falls back to remote address', () => {
    expect(clientIp(undefined, '10.0.0.1', 1)).toBe('10.0.0.1')
    expect(clientIp('', '10.0.0.1', 1)).toBe('10.0.0.1')
    expect(clientIp('   ,  , ', '10.0.0.1', 1)).toBe('10.0.0.1')
  })

  test('trims entries and normalizes ips', () => {
    expect(clientIp(' 203.0.113.9 ,  10.0.0.2 ', '10.0.0.3', 2)).toBe('203.0.113.9')
    expect(clientIp('::ffff:203.0.113.9', '::ffff:10.0.0.1', 1)).toBe('203.0.113.9')
    expect(clientIp(undefined, '::ffff:127.0.0.1', 0)).toBe('127.0.0.1')
  })

  test('handles ipv4 with port in remote/XFF', () => {
    expect(clientIp('203.0.113.9:54321', '10.0.0.1:1234', 1)).toBe('203.0.113.9')
    expect(clientIp(undefined, '10.0.0.1:1234', 0)).toBe('10.0.0.1')
  })

  test('spoofed leftmost entries are ignored when enough hops', () => {
    expect(clientIp('1.1.1.1, 2.2.2.2, 203.0.113.9', '10.0.0.1', 1)).toBe('203.0.113.9')
  })
})
