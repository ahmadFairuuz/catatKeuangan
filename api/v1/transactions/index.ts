import type { VercelRequest, VercelResponse } from '@vercel/node'
import { and, desc, eq, gte, inArray, lte, or, type SQL } from 'drizzle-orm'
import { getDb } from '../../../db/index.js'
import { transactions, wallets } from '../../../db/schema.js'
import { requireAuth } from '../../../server/auth.js'
import {
  isTransactionCategory,
  isTransactionType,
  isValidIsoDate,
  isValidUuid,
  validateTransactionCreateBatch,
} from '../../../server/validation.js'

function getQueryString(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0]?.trim() || undefined
  return typeof value === 'string' ? value.trim() || undefined : undefined
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireAuth(req, res)) return

  try {
    const db = getDb()

    if (req.method === 'GET') {
      const conditions: SQL[] = []

      const type = getQueryString(req.query.type)
      if (type !== undefined) {
        if (!isTransactionType(type)) {
          return res.status(400).json({ error: 'Filter tipe transaksi tidak valid' })
        }
        conditions.push(eq(transactions.type, type))
      }

      const category = getQueryString(req.query.category)
      if (category !== undefined) {
        if (!isTransactionCategory(category)) {
          return res.status(400).json({ error: 'Filter kategori tidak valid' })
        }
        conditions.push(eq(transactions.category, category))
      }

      const walletId = getQueryString(req.query.walletId)
      if (walletId !== undefined) {
        if (!isValidUuid(walletId)) {
          return res.status(400).json({ error: 'Filter ID dompet tidak valid' })
        }
        const walletCondition = or(
          eq(transactions.walletId, walletId),
          eq(transactions.destinationWalletId, walletId),
        )
        if (walletCondition) {
          conditions.push(walletCondition)
        }
      }

      const dateFrom = getQueryString(req.query.dateFrom)
      if (dateFrom !== undefined) {
        if (!isValidIsoDate(dateFrom)) {
          return res.status(400).json({ error: 'Filter dateFrom tidak valid' })
        }
        conditions.push(gte(transactions.date, dateFrom))
      }

      const dateTo = getQueryString(req.query.dateTo)
      if (dateTo !== undefined) {
        if (!isValidIsoDate(dateTo)) {
          return res.status(400).json({ error: 'Filter dateTo tidak valid' })
        }
        conditions.push(lte(transactions.date, dateTo))
      }

      const rawLimit = getQueryString(req.query.limit)
      let limit = 200
      if (rawLimit !== undefined) {
        const parsedLimit = Number(rawLimit)
        if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
          return res.status(400).json({ error: 'Parameter limit tidak valid' })
        }
        limit = Math.min(parsedLimit, 500)
      }

      const rows = await db
        .select()
        .from(transactions)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(transactions.date), desc(transactions.createdAt))
        .limit(limit)

      return res.status(200).json({ transactions: rows })
    }

    if (req.method === 'POST') {
      const parsed = validateTransactionCreateBatch(req.body)
      if (!parsed.ok) {
        return res.status(400).json({ error: parsed.error })
      }

      const uniqueWalletIds = Array.from(
        new Set(
          parsed.data.flatMap((tx) =>
            tx.destinationWalletId
              ? [tx.walletId.toLowerCase(), tx.destinationWalletId.toLowerCase()]
              : [tx.walletId.toLowerCase()],
          ),
        ),
      )

      const foundWallets = await db
        .select({ id: wallets.id })
        .from(wallets)
        .where(inArray(wallets.id, uniqueWalletIds))

      if (foundWallets.length !== uniqueWalletIds.length) {
        return res.status(400).json({ error: 'Dompet tidak ditemukan' })
      }

      const inserted = await db
        .insert(transactions)
        .values(
          parsed.data.map((tx) => ({
            walletId: tx.walletId,
            destinationWalletId: tx.destinationWalletId,
            type: tx.type,
            title: tx.title,
            category: tx.category,
            amount: tx.amount,
            date: tx.date,
            notes: tx.notes,
            items: tx.items,
            source: tx.source,
          })),
        )
        .returning()

      return res.status(201).json({
        transactions: inserted,
        transaction: inserted[0],
      })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    return res.status(500).json({ error: message })
  }
}
