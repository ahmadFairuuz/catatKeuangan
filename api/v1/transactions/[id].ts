import type { VercelRequest, VercelResponse } from '@vercel/node'
import { eq, inArray } from 'drizzle-orm'
import { getDb } from '../../../db/index.js'
import { transactions, wallets } from '../../../db/schema.js'
import { requireAuth } from '../../../server/auth.js'
import { isValidUuid, validateTransactionPatch } from '../../../server/validation.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireAuth(req, res)) return

  const rawId = req.query.id
  const id = Array.isArray(rawId) ? rawId[0] : rawId
  if (!isValidUuid(id)) {
    return res.status(400).json({ error: 'ID transaksi tidak valid' })
  }

  try {
    const db = getDb()

    if (req.method === 'PATCH') {
      const [existing] = await db
        .select()
        .from(transactions)
        .where(eq(transactions.id, id))

      if (!existing) {
        return res.status(404).json({ error: 'Transaksi tidak ditemukan' })
      }

      const parsed = validateTransactionPatch(req.body, existing)
      if (!parsed.ok) {
        return res.status(400).json({ error: parsed.error })
      }

      const uniqueWalletIds = Array.from(
        new Set(
          parsed.data.destinationWalletId
            ? [
                parsed.data.walletId.toLowerCase(),
                parsed.data.destinationWalletId.toLowerCase(),
              ]
            : [parsed.data.walletId.toLowerCase()],
        ),
      )

      const foundWallets = await db
        .select({ id: wallets.id })
        .from(wallets)
        .where(inArray(wallets.id, uniqueWalletIds))

      if (foundWallets.length !== uniqueWalletIds.length) {
        return res.status(400).json({ error: 'Dompet tidak ditemukan' })
      }

      const [updated] = await db
        .update(transactions)
        .set({
          walletId: parsed.data.walletId,
          destinationWalletId: parsed.data.destinationWalletId,
          type: parsed.data.type,
          title: parsed.data.title,
          category: parsed.data.category,
          amount: parsed.data.amount,
          date: parsed.data.date,
          notes: parsed.data.notes,
          items: parsed.data.items,
          updatedAt: new Date(),
        })
        .where(eq(transactions.id, id))
        .returning()

      return res.status(200).json({ transaction: updated })
    }

    if (req.method === 'DELETE') {
      const [deleted] = await db
        .delete(transactions)
        .where(eq(transactions.id, id))
        .returning({ id: transactions.id })

      if (!deleted) {
        return res.status(404).json({ error: 'Transaksi tidak ditemukan' })
      }

      return res.status(200).json({ deleted: true, id: deleted.id })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return res.status(500).json({ error: message })
  }
}
