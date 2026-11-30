import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'

export const SESSION_COOKIE_NAME = 'ck_session'
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30 // 30 hari

const SCRYPT_KEYLEN = 64
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const
const SCRYPT_SALT_REGEX = /^[0-9a-f]{32,}$/i
const SCRYPT_HASH_REGEX = /^[0-9a-f]{128}$/i

const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_ATTEMPTS = 5
const FAILED_LOGIN_DELAY_MS = 700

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

export function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for']
  const forwardedStr = Array.isArray(forwarded) ? forwarded[0] : forwarded
  if (typeof forwardedStr === 'string' && forwardedStr.trim()) {
    const firstIp = forwardedStr.split(',')[0]?.trim()
    if (firstIp) return firstIp
  }

  const realIp = req.headers['x-real-ip']
  const realIpStr = Array.isArray(realIp) ? realIp[0] : realIp
  if (typeof realIpStr === 'string' && realIpStr.trim()) {
    return realIpStr.trim()
  }

  const remote = req.socket?.remoteAddress
  if (typeof remote === 'string' && remote.trim()) {
    return remote.trim()
  }

  return 'unknown'
}

function cleanupExpiredAttempts(now: number): void {
  if (failedLoginAttempts.size <= 1000) return
  for (const [key, record] of failedLoginAttempts.entries()) {
    if (record.resetAt <= now) {
      failedLoginAttempts.delete(key)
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
  cleanupExpiredAttempts(now)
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
