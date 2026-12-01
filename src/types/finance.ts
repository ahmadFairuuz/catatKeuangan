export const WALLET_TYPES = ['cash', 'bank', 'ewallet'] as const
export type WalletType = (typeof WALLET_TYPES)[number]

export const TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]

export const TRANSACTION_SOURCES = ['manual', 'receipt', 'voice'] as const
export type TransactionSource = (typeof TRANSACTION_SOURCES)[number]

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
export type TransactionCategory = (typeof TRANSACTION_CATEGORIES)[number]

export const EXPENSE_CATEGORIES: readonly TransactionCategory[] = [
  'Makan & Minum',
  'Transportasi',
  'Belanja Harian',
  'Tagihan & Kos',
  'Hiburan',
  'Kesehatan',
  'Ganti Mamah',
  'Lainnya',
]

export const INCOME_CATEGORIES: readonly TransactionCategory[] = [
  'Gaji',
  'Bonus',
  'Dari Bu Negara',
  'Ganti Mamah',
  'Lainnya',
]

export const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  cash: 'Tunai',
  bank: 'Bank',
  ewallet: 'E-Wallet',
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Pengeluaran',
  income: 'Pemasukan',
  transfer: 'Transfer',
}

export interface Wallet {
  id: string
  name: string
  type: WalletType
  initialBalance: number
  currentBalance: number
  createdAt: string
  updatedAt: string
}

export interface TransactionLineItem {
  name: string
  qty: number
  price: number
}

export interface Transaction {
  id: string
  walletId: string
  destinationWalletId: string | null
  type: TransactionType
  title: string
  category: TransactionCategory
  amount: number
  date: string
  notes: string | null
  items: TransactionLineItem[] | null
  source: TransactionSource
  createdAt: string
  updatedAt: string
}

export interface TransactionFilters {
  month: string // "YYYY-MM" or "" for all dates
  type: TransactionType | ''
  category: TransactionCategory | ''
  walletId: string
}

export interface WalletPayload {
  name: string
  type: WalletType
  initialBalance: number
}

export interface TransactionPayload {
  walletId: string
  destinationWalletId: string | null
  type: TransactionType
  title: string
  category: TransactionCategory
  amount: number
  date: string
  notes: string | null
  items?: TransactionLineItem[] | null
  source?: TransactionSource
}

export type AiMediaSourceType = 'receipt' | 'voice'

export interface ParsedAiTransaction {
  title: string
  amount: number
  category: TransactionCategory
  date: string // "YYYY-MM-DD" atau ""
  type?: 'expense' | 'income'
  items?: TransactionLineItem[]
}

export interface ParsedMediaResponse {
  source_type: AiMediaSourceType
  transactions: ParsedAiTransaction[]
}
