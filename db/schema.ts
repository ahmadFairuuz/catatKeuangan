import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

export interface TransactionLineItem {
  name: string
  qty: number
  price: number
}

export const WALLET_TYPES = ['cash', 'bank', 'ewallet'] as const
export const TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const
export const TRANSACTION_SOURCES = ['manual', 'receipt', 'voice'] as const
export const TRANSACTION_CATEGORIES = [
  'Makan & Minum',
  'Transportasi',
  'Belanja Harian',
  'Tagihan & Kos',
  'Hiburan',
  'Kesehatan',
  'Ganti Mamah',
  'Gaji',
  'Bonus',
  'Dari Bu Negara',
  'Transfer',
  'Lainnya',
] as const

export const wallets = pgTable('wallets', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  type: text('type', { enum: WALLET_TYPES }).notNull(),
  initialBalance: integer('initial_balance').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    walletId: uuid('wallet_id')
      .notNull()
      .references(() => wallets.id, { onDelete: 'restrict' }),
    destinationWalletId: uuid('destination_wallet_id').references(() => wallets.id, {
      onDelete: 'restrict',
    }),
    type: text('type', { enum: TRANSACTION_TYPES }).notNull(),
    title: text('title').notNull(),
    category: text('category', { enum: TRANSACTION_CATEGORIES }).notNull(),
    amount: integer('amount').notNull(),
    date: text('date').notNull(), // ISO 8601: "YYYY-MM-DD"
    notes: text('notes'),
    items: jsonb('items').$type<TransactionLineItem[] | null>(),
    source: text('source', { enum: TRANSACTION_SOURCES }).notNull().default('manual'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('transactions_date_idx').on(table.date),
    index('transactions_wallet_idx').on(table.walletId),
    index('transactions_type_idx').on(table.type),
  ],
)

export const loginAttempts = pgTable('login_attempts', {
  ip: text('ip').primaryKey(),
  count: integer('count').notNull().default(0),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export type Wallet = typeof wallets.$inferSelect
export type NewWallet = typeof wallets.$inferInsert
export type Transaction = typeof transactions.$inferSelect
export type NewTransaction = typeof transactions.$inferInsert