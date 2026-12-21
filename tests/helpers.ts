import type { APIRequestContext } from '@playwright/test'
import { randomBytes } from 'node:crypto'

export const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3100'
export const NOADMIN_BASE_URL = process.env.E2E_NOADMIN_BASE_URL ?? 'http://localhost:3101'
export const LOCKOUT_BASE_URL = process.env.E2E_LOCKOUT_BASE_URL ?? 'http://localhost:3102'
export const ADMIN_PASSWORD = process.env.NUXT_ADMIN_PASSWORD ?? 'e2e-admin-password'

export function uniqueName(prefix: string) {
  return `${prefix}-${randomBytes(4).toString('hex')}`
}

export function randomIp() {
  const a = () => Math.floor(Math.random() * 200) + 10
  return `${a()}.${a()}.${a()}.${a()}`
}

export async function createGroup(request: APIRequestContext, name = uniqueName('Group'), baseURL = BASE_URL) {
  const res = await request.post(`${baseURL}/api/groups`, { data: { name } })
  if (!res.ok()) throw new Error(`createGroup failed: ${res.status()} ${await res.text()}`)
  return (await res.json()) as { id: string; adminToken: string; name: string }
}

export async function addMember(
  request: APIRequestContext,
  groupId: string,
  body: { name?: string; personId?: string },
  options?: { token?: string; baseURL?: string }
) {
  const baseURL = options?.baseURL ?? BASE_URL
  const headers: Record<string, string> = {}
  if (options?.token) headers.Authorization = `Bearer ${options.token}`
  return request.post(`${baseURL}/api/groups/${groupId}/members`, { data: body, headers })
}

export async function drawGroup(
  request: APIRequestContext,
  groupId: string,
  options?: { token?: string; force?: boolean; baseURL?: string; adminSessionCookie?: string }
) {
  const baseURL = options?.baseURL ?? BASE_URL
  const headers: Record<string, string> = {}
  if (options?.token) headers.Authorization = `Bearer ${options.token}`
  if (options?.adminSessionCookie) headers.Cookie = options.adminSessionCookie
  return request.post(`${baseURL}/api/groups/${groupId}/draw`, {
    data: { force: options?.force ?? false },
    headers,
  })
}

export async function getGroup(
  request: APIRequestContext,
  groupId: string,
  options?: { token?: string; baseURL?: string }
) {
  const baseURL = options?.baseURL ?? BASE_URL
  const headers: Record<string, string> = {}
  if (options?.token) headers.Authorization = `Bearer ${options.token}`
  return request.get(`${baseURL}/api/groups/${groupId}`, { headers })
}

export async function deleteMember(
  request: APIRequestContext,
  groupId: string,
  memberId: string,
  options?: { token?: string; baseURL?: string; adminSessionCookie?: string }
) {
  const baseURL = options?.baseURL ?? BASE_URL
  const headers: Record<string, string> = {}
  if (options?.token) headers.Authorization = `Bearer ${options.token}`
  if (options?.adminSessionCookie) headers.Cookie = options.adminSessionCookie
  return request.delete(`${baseURL}/api/groups/${groupId}/members/${memberId}`, { headers })
}

export async function nextRound(
  request: APIRequestContext,
  groupId: string,
  options?: { token?: string; baseURL?: string; adminSessionCookie?: string }
) {
  const baseURL = options?.baseURL ?? BASE_URL
  const headers: Record<string, string> = {}
  if (options?.token) headers.Authorization = `Bearer ${options.token}`
  if (options?.adminSessionCookie) headers.Cookie = options.adminSessionCookie
  return request.post(`${baseURL}/api/groups/${groupId}/next-round`, { headers })
}

export async function adminLogin(
  request: APIRequestContext,
  password: string,
  options?: { baseURL?: string; xForwardedFor?: string }
) {
  const baseURL = options?.baseURL ?? BASE_URL
  const headers: Record<string, string> = {}
  if (options?.xForwardedFor) headers['X-Forwarded-For'] = options.xForwardedFor
  return request.post(`${baseURL}/api/admin/login`, { data: { password }, headers })
}

export async function adminSession(
  request: APIRequestContext,
  options?: { baseURL?: string; cookie?: string }
) {
  const baseURL = options?.baseURL ?? BASE_URL
  const headers: Record<string, string> = {}
  if (options?.cookie) headers.Cookie = options.cookie
  return request.get(`${baseURL}/api/admin/session`, { headers })
}

export function cookieFromSetCookie(setCookie: string | null): string {
  if (!setCookie) return ''
  return setCookie.split(';')[0] ?? ''
}
