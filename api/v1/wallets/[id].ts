import type { VercelRequest, VercelResponse } from '@vercel/node'
import { eq } from 'drizzle-orm'
import { getDb } from '../../../db/index.js'
import { wallets } from '../../../db/schema.js'
import { requireAuth } from '../../../server/auth.js'
import { isValidUuid, validateWalletPatch } from '../../../server/validation.js'

function isForeignKeyViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  const e = err as { code?: unknown; cause?: { code?: unknown } }
  return e.code === '23503' || e.cause?.code === '23503'
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireAuth(req, res)) return

  const rawId = req.query.id
  const id = Array.isArray(rawId) ? rawId[0] : rawId
  if (!isValidUuid(id)) {
    return res.status(400).json({ error: 'ID dompet tidak valid' })
  }

  try {
    const db = getDb()

    if (req.method === 'PATCH') {
      const parsed = validateWalletPatch(req.body)
      if (!parsed.ok) {
        return res.status(400).json({ error: parsed.error })
      }

      const [updated] = await db
        .update(wallets)
        .set({
          ...parsed.data,
          updatedAt: new Date(),
        })
        .where(eq(wallets.id, id))
        .returning()

      if (!updated) {
        return res.status(404).json({ error: 'Dompet tidak ditemukan' })
      }

      return res.status(200).json({ wallet: updated })
    }

    if (req.method === 'DELETE') {
      try {
        const [deleted] = await db
          .delete(wallets)
          .where(eq(wallets.id, id))
          .returning({ id: wallets.id })

        if (!deleted) {
          return res.status(404).json({ error: 'Dompet tidak ditemukan' })
        }

        return res.status(200).json({ deleted: true, id: deleted.id })
      } catch (err) {
        if (isForeignKeyViolation(err)) {
          return res.status(409).json({
            error: 'Dompet masih memiliki transaksi dan tidak bisa dihapus',
          })
        }
        throw err
      }
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return res.status(500).json({ error: message })
  }
}
