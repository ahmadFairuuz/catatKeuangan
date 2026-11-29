import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from 'drizzle-orm'
import { getDb } from '../../db/index.js'

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  try {
    const db = getDb()
    await db.execute(sql`SELECT 1`)
    return res.status(200).json({ ok: true, db: 'connected' })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return res.status(500).json({ ok: false, error: message })
  }
}