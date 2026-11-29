import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'

export const SESSION_COOKIE_NAME = 'ck_session'
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30 // 30 hari

interface SessionPayload {
  sub: string
  iat: number
  exp: number
}

export function getAuthConfig(): { passcode: string; secret: string } {
  const passcode = process.env.APP_PASSCODE?.trim()
  const secret = process.env.AUTH_SECRET?.trim()
  if (!passcode || !secret) {
    throw new Error('APP_PASSCODE atau AUTH_SECRET belum dikonfigurasi')
  }
  return { passcode, secret }
}

export function verifyPasscode(input: string, expected: string): boolean {
  const inputHash = createHash('sha256').update(input).digest()
  const expectedHash = createHash('sha256').update(expected).digest()
  return timingSafeEqual(inputHash, expectedHash)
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
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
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

export function extractSessionToken(req: VercelRequest): string | null {
  const authHeader = req.headers.authorization
  const authValue = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (typeof authValue === 'string') {
    const match = /^Bearer\s+(.+)$/i.exec(authValue.trim())
    if (match?.[1]) {
      return match[1].trim()
    }
  }

  const cookieHeader = req.headers.cookie
  const rawCookie = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader
  if (typeof rawCookie !== 'string' || !rawCookie) return null

  const pairs = rawCookie.split(';')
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

export function isAuthenticated(req: VercelRequest): boolean {
  const secret = process.env.AUTH_SECRET?.trim()
  if (!secret) return false
  const token = extractSessionToken(req)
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
