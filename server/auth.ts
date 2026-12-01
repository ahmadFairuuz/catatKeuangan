import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { eq, sql } from 'drizzle-orm'
import { getDb } from '../db/index.js'
import { loginAttempts } from '../db/schema.js'

export const SESSION_COOKIE_NAME = 'ck_session'
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7 // 7 hari

const SCRYPT_KEYLEN = 64
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const
const SCRYPT_SALT_REGEX = /^[0-9a-f]{32,}$/i
const SCRYPT_HASH_REGEX = /^[0-9a-f]{128}$/i

const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_ATTEMPTS = 5
const FAILED_LOGIN_DELAY_MS = 700
const AI_WINDOW_MS = 5 * 60 * 1000
const AI_MAX_REQUESTS = 15

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export interface AuthConfig {
  secret: string
  passcodeHash?: string
  passcodePlain?: string
}

interface SessionPayload {
  sub: string
  iat: number
  exp: number
}

interface LoginAttemptRecord {
  count: number
  resetAt: number
}

const failedLoginAttempts = new Map<string, LoginAttemptRecord>()
const aiParseAttempts = new Map<string, LoginAttemptRecord>()

export function getAuthConfig(): AuthConfig {
  const secret = process.env.AUTH_SECRET?.trim()
  const passcodeHash = process.env.APP_PASSCODE_HASH?.trim()
  const passcodePlain = process.env.APP_PASSCODE?.trim()
  if (!secret || (!passcodeHash && !passcodePlain)) {
    throw new Error(
      'AUTH_SECRET dan APP_PASSCODE_HASH (atau APP_PASSCODE) belum dikonfigurasi',
    )
  }
  return {
    secret,
    passcodeHash: passcodeHash || undefined,
    passcodePlain: passcodePlain || undefined,
  }
}

export function hashPasscodeScrypt(passcode: string): string {
  const saltHex = randomBytes(16).toString('hex')
  const derivedHex = scryptSync(
    passcode,
    saltHex,
    SCRYPT_KEYLEN,
    SCRYPT_OPTIONS,
  ).toString('hex')
  return `scrypt:${saltHex}:${derivedHex}`
}

export function verifyScryptHash(input: string, stored: string): boolean {
  const parts = stored.split(':')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false

  const [, saltHex, hashHex] = parts
  if (
    !saltHex ||
    !hashHex ||
    !SCRYPT_SALT_REGEX.test(saltHex) ||
    !SCRYPT_HASH_REGEX.test(hashHex)
  ) {
    return false
  }

  try {
    const derived = scryptSync(input, saltHex, SCRYPT_KEYLEN, SCRYPT_OPTIONS)
    const expected = Buffer.from(hashHex, 'hex')
    return derived.length === expected.length && timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

export function verifyPasscode(input: string, expected: string): boolean {
  const inputHash = createHash('sha256').update(input).digest()
  const expectedHash = createHash('sha256').update(expected).digest()
  return timingSafeEqual(inputHash, expectedHash)
}

export function verifyConfiguredPasscode(
  input: string,
  config: AuthConfig,
): boolean {
  if (!input) return false
  if (config.passcodeHash) {
    return verifyScryptHash(input, config.passcodeHash)
  }
  if (config.passcodePlain) {
    return verifyPasscode(input, config.passcodePlain)
  }
  return false
}

function firstHeaderValue(value: string | string[] | undefined | null): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return trimmed || null
}

function parseFirstIpFromList(value: string | null): string | null {
  if (!value) return null
  const first = value.split(',')[0]?.trim()
  return first ? first.slice(0, 128) : null
}

export function getClientIp(req: VercelRequest): string {
  if (process.env.VERCEL === '1') {
    const vercelIp = parseFirstIpFromList(
      firstHeaderValue(req.headers['x-vercel-forwarded-for']),
    )
    if (vercelIp) return vercelIp
  }

  const realIp = firstHeaderValue(req.headers['x-real-ip'])
  if (realIp) return realIp.slice(0, 128)

  const forwardedIp = parseFirstIpFromList(
    firstHeaderValue(req.headers['x-forwarded-for']),
  )
  if (forwardedIp) return forwardedIp

  const remote = req.socket?.remoteAddress
  if (typeof remote === 'string' && remote.trim()) {
    return remote.trim().slice(0, 128)
  }

  return 'unknown'
}

export function getRequestClientIp(request: Request): string {
  if (process.env.VERCEL === '1') {
    const vercelIp = parseFirstIpFromList(
      request.headers.get('x-vercel-forwarded-for'),
    )
    if (vercelIp) return vercelIp
  }

  const realIp = firstHeaderValue(request.headers.get('x-real-ip'))
  if (realIp) return realIp.slice(0, 128)

  const forwardedIp = parseFirstIpFromList(
    request.headers.get('x-forwarded-for'),
  )
  if (forwardedIp) return forwardedIp

  return 'unknown'
}

function cleanupExpiredAttempts(
  map: Map<string, LoginAttemptRecord>,
  now: number,
): void {
  if (map.size <= 1000) return
  for (const [key, record] of map.entries()) {
    if (record.resetAt <= now) {
      map.delete(key)
    }
  }
}

export function checkLoginRateLimit(
  ip: string,
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now()
  const record = failedLoginAttempts.get(ip)
  if (!record) return { allowed: true }

  if (record.resetAt <= now) {
    failedLoginAttempts.delete(ip)
    return { allowed: true }
  }

  if (record.count >= LOGIN_MAX_ATTEMPTS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((record.resetAt - now) / 1000),
    )
    return { allowed: false, retryAfterSeconds }
  }

  return { allowed: true }
}

export function recordFailedLogin(ip: string): void {
  const now = Date.now()
  cleanupExpiredAttempts(failedLoginAttempts, now)
  const existing = failedLoginAttempts.get(ip)
  if (!existing || existing.resetAt <= now) {
    failedLoginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS })
    return
  }
  existing.count += 1
}

export function clearFailedLogins(ip: string): void {
  failedLoginAttempts.delete(ip)
}

export async function checkLoginRateLimitPersistent(
  ip: string,
): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }> {
  try {
    const db = getDb()
    const [row] = await db
      .select()
      .from(loginAttempts)
      .where(eq(loginAttempts.ip, ip))
      .limit(1)

    if (!row) return { allowed: true }

    const now = Date.now()
    const resetAtMs = row.resetAt.getTime()
    if (resetAtMs <= now) {
      await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip))
      return { allowed: true }
    }

    if (row.count >= LOGIN_MAX_ATTEMPTS) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
      }
    }

    return { allowed: true }
  } catch (err) {
    console.warn('[auth] Fallback rate limit memori:', err)
    return checkLoginRateLimit(ip)
  }
}

export async function recordFailedLoginPersistent(ip: string): Promise<void> {
  try {
    const db = getDb()
    const now = new Date()
    const nextReset = new Date(now.getTime() + LOGIN_WINDOW_MS)
    const nextResetIso = nextReset.toISOString()
    await db
      .insert(loginAttempts)
      .values({ ip, count: 1, resetAt: nextReset, updatedAt: now })
      .onConflictDoUpdate({
        target: loginAttempts.ip,
        set: {
          count: sql`CASE WHEN ${loginAttempts.resetAt} <= NOW() THEN 1 ELSE ${loginAttempts.count} + 1 END`,
          resetAt: sql`CASE WHEN ${loginAttempts.resetAt} <= NOW() THEN ${nextResetIso}::timestamptz ELSE ${loginAttempts.resetAt} END`,
          updatedAt: now,
        },
      })
  } catch {
    recordFailedLogin(ip)
  }
}

export async function clearFailedLoginsPersistent(ip: string): Promise<void> {
  clearFailedLogins(ip)
  try {
    const db = getDb()
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip))
  } catch {
    // Abaikan jika tabel login_attempts belum dimigrasi
  }
}

export function checkAiParseRateLimit(
  ip: string,
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now()
  cleanupExpiredAttempts(aiParseAttempts, now)
  const record = aiParseAttempts.get(ip)
  if (!record || record.resetAt <= now) {
    aiParseAttempts.set(ip, { count: 1, resetAt: now + AI_WINDOW_MS })
    return { allowed: true }
  }
  if (record.count >= AI_MAX_REQUESTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
    }
  }
  record.count += 1
  return { allowed: true }
}

function extractUrlHost(urlStr: string | null): string | null {
  if (!urlStr) return null
  try {
    return new URL(urlStr).host.toLowerCase()
  } catch {
    return null
  }
}

function isOriginMatchingHost(params: {
  method: string
  secFetchSite: string | null
  origin: string | null
  referer: string | null
  host: string | null
  forwardedHost: string | null
}): boolean {
  if (!MUTATING_METHODS.has(params.method.toUpperCase())) {
    return true
  }

  if (params.secFetchSite?.toLowerCase() === 'cross-site') {
    return false
  }

  const allowedHosts = new Set(
    [params.host, params.forwardedHost]
      .filter((h): h is string => Boolean(h))
      .map((h) => h.split(',')[0]?.trim().toLowerCase())
      .filter(Boolean),
  )

  if (allowedHosts.size === 0) {
    return true
  }

  if (params.origin) {
    const originHost = extractUrlHost(params.origin)
    return originHost !== null && allowedHosts.has(originHost)
  }

  if (params.referer) {
    const refererHost = extractUrlHost(params.referer)
    return refererHost !== null && allowedHosts.has(refererHost)
  }

  return true
}

export function verifySameOrigin(
  req: VercelRequest,
  res: VercelResponse,
): boolean {
  const ok = isOriginMatchingHost({
    method: req.method ?? 'GET',
    secFetchSite: firstHeaderValue(req.headers['sec-fetch-site']),
    origin: firstHeaderValue(req.headers.origin),
    referer: firstHeaderValue(req.headers.referer),
    host: firstHeaderValue(req.headers.host),
    forwardedHost: firstHeaderValue(req.headers['x-forwarded-host']),
  })
  if (ok) return true
  res.status(403).json({ error: 'Permintaan lintas origin ditolak' })
  return false
}

export function isSameOriginRequest(request: Request): boolean {
  return isOriginMatchingHost({
    method: request.method,
    secFetchSite: request.headers.get('sec-fetch-site'),
    origin: request.headers.get('origin'),
    referer: request.headers.get('referer'),
    host: request.headers.get('host'),
    forwardedHost: request.headers.get('x-forwarded-host'),
  })
}

export function waitFailedLoginDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS))
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac('sha256', secret).update(encodedPayload).digest('base64url')
}

export function createSessionToken(secret: string): string {
  const now = Date.now()
  const payload: SessionPayload = {
    sub: 'owner',
    iat: now,
    exp: now + SESSION_MAX_AGE_SECONDS * 1000,
  }
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  )
  const signature = signPayload(encodedPayload, secret)
  return `${encodedPayload}.${signature}`
}

export function verifySessionToken(token: string, secret: string): boolean {
  const parts = token.split('.')
  if (parts.length !== 2) return false

  const [encodedPayload, signature] = parts
  if (!encodedPayload || !signature) return false

  const expectedSig = signPayload(encodedPayload, secret)
  const sigBuf = Buffer.from(signature, 'utf8')
  const expectedBuf = Buffer.from(expectedSig, 'utf8')
  if (sigBuf.length !== expectedBuf.length) return false
  if (!timingSafeEqual(sigBuf, expectedBuf)) return false

  try {
    const raw = Buffer.from(encodedPayload, 'base64url').toString('utf8')
    const payload = JSON.parse(raw) as Partial<SessionPayload>
    return (
      payload.sub === 'owner' &&
      typeof payload.exp === 'number' &&
      Number.isFinite(payload.exp) &&
      payload.exp > Date.now()
    )
  } catch {
    return false
  }
}

export function extractSessionTokenFromHeaders(
  authValue: string | null,
  cookieValue: string | null,
): string | null {
  if (typeof authValue === 'string' && authValue) {
    const match = /^Bearer\s+(.+)$/i.exec(authValue.trim())
    if (match?.[1]) {
      return match[1].trim()
    }
  }

  if (typeof cookieValue !== 'string' || !cookieValue) return null

  const pairs = cookieValue.split(';')
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=')
    if (eqIndex === -1) continue
    const name = pair.slice(0, eqIndex).trim()
    if (name !== SESSION_COOKIE_NAME) continue
    const rawValue = pair.slice(eqIndex + 1).trim()
    if (!rawValue) return null
    try {
      return decodeURIComponent(rawValue)
    } catch {
      return null
    }
  }

  return null
}

export function extractSessionToken(req: VercelRequest): string | null {
  const authHeader = req.headers.authorization
  const authValue = Array.isArray(authHeader) ? authHeader[0] : authHeader
  const cookieHeader = req.headers.cookie
  const rawCookie = Array.isArray(cookieHeader)
    ? cookieHeader.join('; ')
    : cookieHeader
  return extractSessionTokenFromHeaders(authValue ?? null, rawCookie ?? null)
}

export function isAuthenticated(req: VercelRequest): boolean {
  const secret = process.env.AUTH_SECRET?.trim()
  if (!secret) return false
  const token = extractSessionToken(req)
  if (!token) return false
  return verifySessionToken(token, secret)
}

export function isAuthenticatedRequest(request: Request): boolean {
  const secret = process.env.AUTH_SECRET?.trim()
  if (!secret) return false
  const token = extractSessionTokenFromHeaders(
    request.headers.get('authorization'),
    request.headers.get('cookie'),
  )
  if (!token) return false
  return verifySessionToken(token, secret)
}

export function requireAuth(req: VercelRequest, res: VercelResponse): boolean {
  if (!verifySameOrigin(req, res)) return false
  if (isAuthenticated(req)) return true
  res.status(401).json({ error: 'Unauthorized' })
  return false
}

function isSecureCookieEnvironment(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1'
}

export function setSessionCookie(res: VercelResponse, token: string): void {
  const securePart = isSecureCookieEnvironment() ? '; Secure' : ''
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${securePart}`,
  )
}

export function clearSessionCookie(res: VercelResponse): void {
  const securePart = isSecureCookieEnvironment() ? '; Secure' : ''
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${securePart}`,
  )
}
