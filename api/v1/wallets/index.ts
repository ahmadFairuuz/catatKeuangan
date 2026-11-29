import type { VercelRequest, VercelResponse } from '@vercel/node'
import { asc } from 'drizzle-orm'
import { getDb } from '../../../db/index.js'
import { transactions, wallets } from '../../../db/schema.js'
import { requireAuth } from '../../../server/auth.js'
import { validateWalletCreate } from '../../../server/validation.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireAuth(req, res)) return

  try {
    const db = getDb()

    if (req.method === 'GET') {
      const [walletRows, txRows] = await Promise.all([
        db.select().from(wallets).orderBy(asc(wallets.createdAt)),
        db
          .select({
            walletId: transactions.walletId,
            destinationWalletId: transactions.destinationWalletId,
            type: transactions.type,
            amount: transactions.amount,
          })
          .from(transactions),
      ])

      const balanceMap: Record<string, number> = {}
      for (const wallet of walletRows) {
        balanceMap[wallet.id] = wallet.initialBalance
      }

      for (const tx of txRows) {
        if (tx.type === 'income') {
          balanceMap[tx.walletId] = (balanceMap[tx.walletId] ?? 0) + tx.amount
        } else if (tx.type === 'expense') {
          balanceMap[tx.walletId] = (balanceMap[tx.walletId] ?? 0) - tx.amount
        } else if (tx.type === 'transfer') {
          balanceMap[tx.walletId] = (balanceMap[tx.walletId] ?? 0) - tx.amount
          if (tx.destinationWalletId) {
            balanceMap[tx.destinationWalletId] =
              (balanceMap[tx.destinationWalletId] ?? 0) + tx.amount
          }
        }
      }

      const result = walletRows.map((wallet) => ({
        ...wallet,
        currentBalance: balanceMap[wallet.id] ?? wallet.initialBalance,
      }))

      const totalBalance = result.reduce((sum, w) => sum + w.currentBalance, 0)
      return res.status(200).json({ wallets: result, totalBalance })
    }

    if (req.method === 'POST') {
      const parsed = validateWalletCreate(req.body)
      if (!parsed.ok) {
        return res.status(400).json({ error: parsed.error })
      }

      const [inserted] = await db
        .insert(wallets)
        .values({
          name: parsed.data.name,
          type: parsed.data.type,
          initialBalance: parsed.data.initialBalance,
        })
        .returning()

      return res.status(201).json({
        wallet: {
          ...inserted,
          currentBalance: inserted.initialBalance,
        },
      })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return res.status(500).json({ error: message })
  }
}
