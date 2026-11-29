import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from 'drizzle-orm'
import { db } from '../../db'

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  try {
    await db.execute(sql`SELECT 1`)
    return res.status(200).json({ ok: true, db: 'connected' })
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'DB connection failed' })
  }
}