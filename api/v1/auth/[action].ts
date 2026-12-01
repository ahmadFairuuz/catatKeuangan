import type { VercelRequest, VercelResponse } from '@vercel/node'
import {
  checkLoginRateLimitPersistent,
  clearFailedLoginsPersistent,
  clearSessionCookie,
  createSessionToken,
  getAuthConfig,
  getClientIp,
  isAuthenticated,
  recordFailedLoginPersistent,
  setSessionCookie,
  verifyConfiguredPasscode,
  verifySameOrigin,
  waitFailedLoginDelay,
} from '../../../server/auth.js'

function parseBodyObject(body: unknown): Record<string, unknown> {
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body) as unknown
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {}
    } catch {
      return {}
    }
  }
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
    return body as Record<string, unknown>
  }
  return {}
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const rawAction = req.query.action
  const action = Array.isArray(rawAction) ? rawAction[0] : rawAction

  if (action === 'me') {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' })
    }
    return res.status(200).json({ authenticated: isAuthenticated(req) })
  }

  if (action === 'logout') {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' })
    }
    if (!verifySameOrigin(req, res)) return
    clearSessionCookie(res)
    return res.status(200).json({ authenticated: false })
  }

  if (action === 'login') {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' })
    }
    if (!verifySameOrigin(req, res)) return

    const clientIp = getClientIp(req)
    const rateLimit = await checkLoginRateLimitPersistent(clientIp)
    if (!rateLimit.allowed) {
      res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds))
      return res.status(429).json({
        error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(rateLimit.retryAfterSeconds / 60)} menit.`,
      })
    }

    let authConfig
    try {
      authConfig = getAuthConfig()
    } catch {
      return res
        .status(500)
        .json({ error: 'Konfigurasi autentikasi server belum lengkap' })
    }

    const body = parseBodyObject(req.body)
    const input = typeof body.passcode === 'string' ? body.passcode : ''

    if (!verifyConfiguredPasscode(input, authConfig)) {
      await recordFailedLoginPersistent(clientIp)
      await waitFailedLoginDelay()
      return res.status(401).json({ error: 'Password salah' })
    }

    await clearFailedLoginsPersistent(clientIp)
    const token = createSessionToken(authConfig.secret)
    setSessionCookie(res, token)
    return res.status(200).json({ authenticated: true })
  }

  return res.status(404).json({ error: 'Not found' })
}
