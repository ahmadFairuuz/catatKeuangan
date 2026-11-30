import {
  TRANSACTION_CATEGORIES,
  TRANSACTION_SOURCES,
  TRANSACTION_TYPES,
  WALLET_TYPES,
  type TransactionLineItem,
} from '../db/schema.js'

export type WalletType = (typeof WALLET_TYPES)[number]
export type TransactionType = (typeof TRANSACTION_TYPES)[number]
export type TransactionCategory = (typeof TRANSACTION_CATEGORIES)[number]
export type TransactionSource = (typeof TRANSACTION_SOURCES)[number]

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string }

export interface ValidatedWalletCreate {
  name: string
  type: WalletType
  initialBalance: number
}

export interface ValidatedWalletPatch {
  name?: string
  type?: WalletType
  initialBalance?: number
}

export interface ValidatedTransaction {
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
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
}

function parseJsonBody(body: unknown): unknown {
  if (typeof body !== 'string') return body
  const trimmed = body.trim()
  if (!trimmed) return undefined
  try {
    return JSON.parse(trimmed) as unknown
  } catch {
    return undefined
  }
}

export function isValidUuid(val: unknown): val is string {
  return typeof val === 'string' && UUID_REGEX.test(val.trim())
}

export function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string') return false
  const match = ISO_DATE_REGEX.exec(val)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const dt = new Date(Date.UTC(year, month - 1, day))
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  )
}

function isWalletType(val: unknown): val is WalletType {
  return typeof val === 'string' && (WALLET_TYPES as readonly string[]).includes(val)
}

export function isTransactionType(val: unknown): val is TransactionType {
  return (
    typeof val === 'string' && (TRANSACTION_TYPES as readonly string[]).includes(val)
  )
}

export function isTransactionCategory(val: unknown): val is TransactionCategory {
  return (
    typeof val === 'string' &&
    (TRANSACTION_CATEGORIES as readonly string[]).includes(val)
  )
}

function isTransactionSource(val: unknown): val is TransactionSource {
  return (
    typeof val === 'string' &&
    (TRANSACTION_SOURCES as readonly string[]).includes(val)
  )
}

export function validateWalletCreate(
  rawBody: unknown,
): ValidationResult<ValidatedWalletCreate> {
  const body = parseJsonBody(rawBody)
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Format payload dompet tidak valid' }
  }

  if (typeof body.name !== 'string' || !body.name.trim()) {
    return { ok: false, error: 'Nama dompet wajib diisi' }
  }
  const name = body.name.trim()
  if (name.length > 60) {
    return { ok: false, error: 'Nama dompet maksimal 60 karakter' }
  }

  if (!isWalletType(body.type)) {
    return { ok: false, error: 'Tipe dompet harus cash, bank, atau ewallet' }
  }

  let initialBalance = 0
  if (body.initialBalance !== undefined) {
    if (
      typeof body.initialBalance !== 'number' ||
      !Number.isSafeInteger(body.initialBalance) ||
      body.initialBalance < 0
    ) {
      return { ok: false, error: 'Saldo awal harus bilangan bulat >= 0' }
    }
    initialBalance = body.initialBalance
  }

  return { ok: true, data: { name, type: body.type, initialBalance } }
}

export function validateWalletPatch(
  rawBody: unknown,
): ValidationResult<ValidatedWalletPatch> {
  const body = parseJsonBody(rawBody)
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Format payload dompet tidak valid' }
  }

  const patch: ValidatedWalletPatch = {}

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      return { ok: false, error: 'Nama dompet tidak boleh kosong' }
    }
    const name = body.name.trim()
    if (name.length > 60) {
      return { ok: false, error: 'Nama dompet maksimal 60 karakter' }
    }
    patch.name = name
  }

  if (body.type !== undefined) {
    if (!isWalletType(body.type)) {
      return { ok: false, error: 'Tipe dompet harus cash, bank, atau ewallet' }
    }
    patch.type = body.type
  }

  if (body.initialBalance !== undefined) {
    if (
      typeof body.initialBalance !== 'number' ||
      !Number.isSafeInteger(body.initialBalance) ||
      body.initialBalance < 0
    ) {
      return { ok: false, error: 'Saldo awal harus bilangan bulat >= 0' }
    }
    patch.initialBalance = body.initialBalance
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'Tidak ada perubahan data dompet' }
  }

  return { ok: true, data: patch }
}

export function validateSingleTransaction(
  item: unknown,
): ValidationResult<ValidatedTransaction> {
  if (!isPlainObject(item)) {
    return { ok: false, error: 'Format data transaksi tidak valid' }
  }

  if (!isTransactionType(item.type)) {
    return { ok: false, error: 'Tipe transaksi harus expense, income, atau transfer' }
  }
  const type = item.type

  if (!isValidUuid(item.walletId)) {
    return { ok: false, error: 'Dompet sumber wajib dipilih' }
  }
  const walletId = item.walletId.trim()

  let destinationWalletId: string | null = null
  if (type === 'transfer') {
    if (!isValidUuid(item.destinationWalletId)) {
      return { ok: false, error: 'Dompet tujuan wajib dipilih untuk transfer' }
    }
    destinationWalletId = item.destinationWalletId.trim()
    if (destinationWalletId.toLowerCase() === walletId.toLowerCase()) {
      return { ok: false, error: 'Dompet tujuan harus berbeda dari dompet sumber' }
    }
  }

  if (typeof item.title !== 'string' || !item.title.trim()) {
    return { ok: false, error: 'Judul transaksi wajib diisi' }
  }
  const title = item.title.trim()
  if (title.length > 120) {
    return { ok: false, error: 'Judul transaksi maksimal 120 karakter' }
  }

  let category: TransactionCategory
  if (
    type === 'transfer' &&
    (item.category === undefined || item.category === '')
  ) {
    category = 'Transfer'
  } else if (isTransactionCategory(item.category)) {
    category = item.category
  } else {
    return { ok: false, error: 'Kategori transaksi tidak valid' }
  }

  if (
    typeof item.amount !== 'number' ||
    !Number.isSafeInteger(item.amount) ||
    item.amount <= 0
  ) {
    return { ok: false, error: 'Nominal harus bilangan bulat lebih dari 0' }
  }

  if (!isValidIsoDate(item.date)) {
    return { ok: false, error: 'Tanggal tidak valid (gunakan format YYYY-MM-DD)' }
  }

  let notes: string | null = null
  if (item.notes !== undefined && item.notes !== null) {
    if (typeof item.notes !== 'string') {
      return { ok: false, error: 'Catatan harus berupa teks' }
    }
    const trimmedNotes = item.notes.trim()
    if (trimmedNotes.length > 500) {
      return { ok: false, error: 'Catatan maksimal 500 karakter' }
    }
    notes = trimmedNotes ? trimmedNotes : null
  }

  let items: TransactionLineItem[] | null = null
  if (type !== 'transfer' && item.items !== undefined && item.items !== null) {
    if (!Array.isArray(item.items)) {
      return { ok: false, error: 'Rincian item harus berupa array' }
    }
    if (item.items.length > 50) {
      return { ok: false, error: 'Rincian item maksimal 50 baris' }
    }
    const validatedItems: TransactionLineItem[] = []
    for (let i = 0; i < item.items.length; i++) {
      const rawLine = item.items[i]
      if (!isPlainObject(rawLine)) {
        return { ok: false, error: `Rincian item #${i + 1} tidak valid` }
      }
      if (typeof rawLine.name !== 'string' || !rawLine.name.trim()) {
        return {
          ok: false,
          error: `Nama rincian item #${i + 1} wajib diisi`,
        }
      }
      const lineName = rawLine.name.trim()
      if (lineName.length > 120) {
        return {
          ok: false,
          error: `Nama rincian item #${i + 1} maksimal 120 karakter`,
        }
      }
      const lineQty = rawLine.qty === undefined ? 1 : rawLine.qty
      if (
        typeof lineQty !== 'number' ||
        !Number.isSafeInteger(lineQty) ||
        lineQty < 1 ||
        lineQty > 9999
      ) {
        return {
          ok: false,
          error: `Jumlah (qty) item #${i + 1} harus bilangan bulat 1-9999`,
        }
      }
      if (
        typeof rawLine.price !== 'number' ||
        !Number.isSafeInteger(rawLine.price) ||
        rawLine.price <= 0
      ) {
        return {
          ok: false,
          error: `Harga item #${i + 1} harus bilangan bulat lebih dari 0`,
        }
      }
      validatedItems.push({
        name: lineName,
        qty: lineQty,
        price: rawLine.price,
      })
    }
    items = validatedItems.length > 0 ? validatedItems : null
  }

  let source: TransactionSource = 'manual'
  if (item.source !== undefined) {
    if (!isTransactionSource(item.source)) {
      return { ok: false, error: 'Source transaksi tidak valid' }
    }
    source = item.source
  }

  return {
    ok: true,
    data: {
      walletId,
      destinationWalletId,
      type,
      title,
      category,
      amount: item.amount,
      date: item.date,
      notes,
      items,
      source,
    },
  }
}

export function validateTransactionCreateBatch(
  rawBody: unknown,
): ValidationResult<ValidatedTransaction[]> {
  const body = parseJsonBody(rawBody)
  let rawItems: unknown[]
  if (Array.isArray(body)) {
    rawItems = body
  } else if (isPlainObject(body) && Array.isArray(body.transactions)) {
    rawItems = body.transactions
  } else if (isPlainObject(body)) {
    rawItems = [body]
  } else {
    return { ok: false, error: 'Format payload transaksi tidak valid' }
  }

  if (rawItems.length === 0) {
    return { ok: false, error: 'Minimal harus ada 1 transaksi' }
  }
  if (rawItems.length > 50) {
    return { ok: false, error: 'Maksimal 50 transaksi dalam satu batch' }
  }

  const validated: ValidatedTransaction[] = []
  for (let i = 0; i < rawItems.length; i++) {
    const res = validateSingleTransaction(rawItems[i])
    if (!res.ok) {
      return {
        ok: false,
        error: rawItems.length > 1 ? `Item #${i + 1}: ${res.error}` : res.error,
      }
    }
    validated.push(res.data)
  }

  return { ok: true, data: validated }
}

const PATCHABLE_TX_KEYS = [
  'walletId',
  'destinationWalletId',
  'type',
  'title',
  'category',
  'amount',
  'date',
  'notes',
  'items',
] as const

export function validateTransactionPatch(
  rawBody: unknown,
  existing: {
    walletId: string
    destinationWalletId: string | null
    type: string
    title: string
    category: string
    amount: number
    date: string
    notes: string | null
    items?: TransactionLineItem[] | null
    source: string
  },
): ValidationResult<ValidatedTransaction> {
  const body = parseJsonBody(rawBody)
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Format payload transaksi tidak valid' }
  }

  const hasUpdates = PATCHABLE_TX_KEYS.some((key) => body[key] !== undefined)
  if (!hasUpdates) {
    return { ok: false, error: 'Tidak ada perubahan data transaksi' }
  }

  const nextType = body.type !== undefined ? body.type : existing.type
  const merged = {
    walletId: body.walletId !== undefined ? body.walletId : existing.walletId,
    destinationWalletId:
      nextType === 'transfer'
        ? body.destinationWalletId !== undefined
          ? body.destinationWalletId
          : existing.destinationWalletId
        : null,
    type: nextType,
    title: body.title !== undefined ? body.title : existing.title,
    category: body.category !== undefined ? body.category : existing.category,
    amount: body.amount !== undefined ? body.amount : existing.amount,
    date: body.date !== undefined ? body.date : existing.date,
    notes: body.notes !== undefined ? body.notes : existing.notes,
    items:
      nextType === 'transfer'
        ? null
        : body.items !== undefined
          ? body.items
          : (existing.items ?? null),
    source: existing.source,
  }

  return validateSingleTransaction(merged)
}
