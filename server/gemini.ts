import {
  TRANSACTION_CATEGORIES,
  type TransactionLineItem,
} from '../db/schema.js'
import {
  isTransactionCategory,
  isValidIsoDate,
  type TransactionCategory,
} from './validation.js'

export const MAX_MEDIA_BYTES = 4 * 1024 * 1024 // 4 MB (aman di bawah limit 4.5 MB Vercel)

export type MediaSourceType = 'receipt' | 'voice'

export interface ParsedAiTransaction {
  title: string
  amount: number
  category: TransactionCategory
  date: string
  type: 'expense' | 'income'
  items?: TransactionLineItem[]
}

export interface ParseMediaResult {
  source_type: MediaSourceType
  transactions: ParsedAiTransaction[]
}

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
])

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'video/mp4': 'audio/mp4',
  'audio/mp3': 'audio/mpeg',
  'video/webm': 'audio/webm',
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  webm: 'audio/webm',
  mp4: 'audio/mp4',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
}

const AI_ALLOWED_CATEGORIES = TRANSACTION_CATEGORIES.filter(
  (category) => category !== 'Transfer',
)

export function normalizeMediaMimeType(
  rawMime: string,
  filename: string,
): { mimeType: string; sourceType: MediaSourceType } | null {
  const baseMime = rawMime.split(';')[0]?.trim().toLowerCase() ?? ''
  let resolved = MIME_ALIASES[baseMime] ?? baseMime

  if (!resolved || resolved === 'application/octet-stream') {
    const ext = filename.split('.').pop()?.trim().toLowerCase() ?? ''
    resolved = EXTENSION_MIME_MAP[ext] ?? ''
  }

  if (IMAGE_MIME_TYPES.has(resolved)) {
    return { mimeType: resolved, sourceType: 'receipt' }
  }
  if (AUDIO_MIME_TYPES.has(resolved)) {
    return { mimeType: resolved, sourceType: 'voice' }
  }
  return null
}

function getYesterdayIsoDate(todayIsoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIsoDate)
  if (!match) return ''
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) - 1),
  )
  return dt.toISOString().slice(0, 10)
}

function buildPrompt(sourceType: MediaSourceType, todayIsoDate: string): string {
  const categoryList = AI_ALLOWED_CATEGORIES.join(', ')
  const yesterdayIsoDate = getYesterdayIsoDate(todayIsoDate)

  if (sourceType === 'receipt') {
    return [
      'Kamu adalah asisten pencatat keuangan pribadi Indonesia.',
      'Analisis gambar struk/bukti pembayaran ini dan ekstrak transaksi beserta rincian itemnya ke format JSON sesuai skema.',
      'Aturan:',
      '1. Ekstrak 1 transaksi total pembayaran dengan nama merchant/toko pada field "title" (maksimal 80 karakter), KECUALI jika gambar jelas berisi beberapa struk/tagihan terpisah.',
      '2. Jangan menghitung ganda item + subtotal + pajak + grand total pada "amount". Field "amount" harus berupa total akhir yang dibayar dalam bilangan bulat integer Rupiah (tanpa titik, koma, atau Rp). Contoh: Rp 47.000 -> 47000.',
      '3. Isi field "items" dengan rincian barang/menu yang dibeli pada struk tersebut: "name" (nama item), "qty" (jumlah integer minimal 1), dan "price" (total harga baris item tersebut dalam integer Rupiah, misal 2 X 12.000 = 24000). Jangan masukkan baris Sub Total, Total, Bayar, Cash, atau Kembali ke dalam "items". Jika tidak ada rincian item, kembalikan "items": [].',
      `4. "category" wajib pilih salah satu dari: ${categoryList}.`,
      '5. "date" format YYYY-MM-DD jika terbaca di struk; isi "" (string kosong) jika tidak terbaca.',
      '6. "type" gunakan "expense" untuk pembelian/pembayaran, atau "income" jika jelas bukti pemasukan/transfer masuk.',
    ].join('\n')
  }

  return [
    'Kamu adalah asisten pencatat keuangan pribadi Indonesia.',
    'Dengarkan rekaman suara bahasa Indonesia ini dan pecah menjadi satu atau beberapa transaksi terpisah ke dalam array JSON "transactions".',
    `Konteks tanggal: hari ini adalah ${todayIsoDate}${yesterdayIsoDate ? `, kemarin adalah ${yesterdayIsoDate}` : ''}.`,
    'Aturan:',
    '1. Jika pembicara menyebut beberapa transaksi dalam satu kalimat (contoh: "beli kopi 22 ribu, isi bensin 35 ribu, parkir 2 ribu"), pecah menjadi objek terpisah di dalam array "transactions".',
    '2. Konversi nominal slang/lisan Indonesia ke integer Rupiah penuh: "rb"/"ribu"/"k" = x1000, "jt"/"juta" = x1000000, "gopek" = 500, "seceng" = 1000, "noceng" = 2000, "goceng" = 5000, "ceban" = 10000, "noban" = 20000, "gocap" = 50000, "cepek ribu" = 100000, "setengah juta" = 500000.',
    '3. "title" buat singkat, jelas, dan rapi (maksimal 80 karakter).',
    `4. "category" wajib pilih salah satu dari: ${categoryList}.`,
    '5. "date" format YYYY-MM-DD jika pembicara menyebut waktu (misal "tadi pagi"/"hari ini" -> tanggal hari ini, "kemarin" -> tanggal kemarin), atau "" jika tidak disebut.',
    '6. "type" gunakan "income" jika pembicara menyebut pemasukan (gaji, gajian, bonus, dikasih uang, refund, pemasukan, dari bu negara, atau mamah ganti uang), selain itu gunakan "expense" (termasuk saat menalangi belanja mamah dengan kategori "Ganti Mamah").',
    '7. Gunakan kategori "Ganti Mamah" jika transaksi untuk menalangi mamah atau uang penggantian dari mamah, dan gunakan "Dari Bu Negara" jika pemasukan berasal dari bu negara.',
    '8. Jika audio hening, tidak jelas, atau tidak menyebut transaksi keuangan, kembalikan array "transactions" kosong [].',
  ].join('\n')
}

export function sanitizeGeminiTransactions(raw: unknown): ParsedAiTransaction[] {
  let list: unknown[] = []
  if (Array.isArray(raw)) {
    list = raw
  } else if (
    typeof raw === 'object' &&
    raw !== null &&
    'transactions' in raw &&
    Array.isArray((raw as { transactions: unknown }).transactions)
  ) {
    list = (raw as { transactions: unknown[] }).transactions
  }

  const sanitized: ParsedAiTransaction[] = []
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      continue
    }
    const item = entry as Record<string, unknown>
    const numericAmount = Math.round(Number(item.amount))
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      continue
    }

    const rawTitle = typeof item.title === 'string' ? item.title.trim() : ''
    const title = (rawTitle || 'Transaksi').slice(0, 120)

    const category: TransactionCategory = isTransactionCategory(item.category)
      ? item.category
      : 'Lainnya'

    const date = isValidIsoDate(item.date) ? item.date : ''
    const type: 'expense' | 'income' =
      item.type === 'income' ? 'income' : 'expense'

    const sanitizedItems: TransactionLineItem[] = []
    if (Array.isArray(item.items)) {
      for (const rawLine of item.items) {
        if (
          typeof rawLine !== 'object' ||
          rawLine === null ||
          Array.isArray(rawLine)
        ) {
          continue
        }
        const line = rawLine as Record<string, unknown>
        const rawName = typeof line.name === 'string' ? line.name.trim() : ''
        const linePrice = Math.round(Number(line.price))
        if (
          !rawName ||
          !Number.isSafeInteger(linePrice) ||
          linePrice <= 0
        ) {
          continue
        }
        const rawQty = Math.round(Number(line.qty))
        const lineQty =
          Number.isSafeInteger(rawQty) && rawQty >= 1 && rawQty <= 9999
            ? rawQty
            : 1
        sanitizedItems.push({
          name: rawName.slice(0, 120),
          qty: lineQty,
          price: linePrice,
        })
        if (sanitizedItems.length >= 50) break
      }
    }

    sanitized.push({
      title,
      amount: numericAmount,
      category,
      date,
      type,
      ...(sanitizedItems.length > 0 ? { items: sanitizedItems } : {}),
    })

    if (sanitized.length >= 50) break
  }

  return sanitized
}

const DEFAULT_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-4-hydrogen',
] as const

class GeminiAttemptError extends Error {
  retryable: boolean

  constructor(message: string, retryable: boolean) {
    super(message)
    this.name = 'GeminiAttemptError'
    this.retryable = retryable
  }
}

export function getGeminiConfig(): {
  apiKey: string
  model: string
  models: string[]
} {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di server')
  }

  const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash'
  const rawFallbacks = process.env.GEMINI_FALLBACK_MODELS?.trim()
  const fallbackList = rawFallbacks
    ? rawFallbacks
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean)
    : [...DEFAULT_FALLBACK_MODELS]

  const models: string[] = []
  for (const candidate of [primaryModel, ...fallbackList]) {
    if (!models.includes(candidate)) {
      models.push(candidate)
    }
  }

  return { apiKey, model: primaryModel, models }
}

function stripJsonCodeFences(text: string): string {
  const trimmed = text.trim()
  if (!trimmed.startsWith('```')) return trimmed
  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
}

function isRetryableModelError(status: number, apiMessage: string): boolean {
  if (status === 429 || status >= 500) return true
  if (status === 404 || status === 400) {
    return /not found|no longer available|not supported|unknown model|invalid argument/i.test(
      apiMessage,
    )
  }
  return false
}

async function callGeminiSingleModel(params: {
  apiKey: string
  model: string
  promptText: string
  mimeType: string
  base64Data: string
  sourceType: MediaSourceType
  timeoutMs: number
}): Promise<ParseMediaResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`

  const generationConfig: Record<string, unknown> = {
    temperature: 0.1,
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        transactions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              amount: { type: 'INTEGER' },
              category: {
                type: 'STRING',
                enum: AI_ALLOWED_CATEGORIES,
              },
              date: { type: 'STRING' },
              type: {
                type: 'STRING',
                enum: ['expense', 'income'],
              },
              items: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    name: { type: 'STRING' },
                    qty: { type: 'INTEGER' },
                    price: { type: 'INTEGER' },
                  },
                  required: ['name', 'qty', 'price'],
                },
              },
            },
            required: ['title', 'amount', 'category', 'date', 'type'],
          },
        },
      },
      required: ['transactions'],
    },
  }

  if (/gemini-[34]/i.test(params.model)) {
    generationConfig.thinkingConfig = { thinkingLevel: 'LOW' }
  }

  const payload = {
    contents: [
      {
        parts: [
          {
            text: params.promptText,
          },
          {
            inline_data: {
              mime_type: params.mimeType,
              data: params.base64Data,
            },
          },
        ],
      },
    ],
    generationConfig,
  }

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(params.timeoutMs),
    })
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError')
    ) {
      throw new GeminiAttemptError(
        'Permintaan ke Gemini API melebihi batas waktu (timeout). Coba ulangi lagi.',
        true,
      )
    }
    throw err
  }

  const responseText = await response.text()
  let parsedBody: unknown = null
  if (responseText) {
    try {
      parsedBody = JSON.parse(responseText) as unknown
    } catch {
      parsedBody = null
    }
  }

  if (!response.ok) {
    const apiMessage =
      typeof parsedBody === 'object' &&
      parsedBody !== null &&
      'error' in parsedBody &&
      typeof (parsedBody as { error?: { message?: unknown } }).error?.message ===
        'string'
        ? (parsedBody as { error: { message: string } }).error.message
        : `Status ${response.status}`

    const friendlyMessage =
      response.status === 429
        ? 'Batas pemakaian Gemini API sementara penuh, coba lagi beberapa saat lagi.'
        : `Gagal memproses media dengan Gemini: ${apiMessage}`

    throw new GeminiAttemptError(
      friendlyMessage,
      isRetryableModelError(response.status, apiMessage),
    )
  }

  const parts =
    typeof parsedBody === 'object' &&
    parsedBody !== null &&
    'candidates' in parsedBody &&
    Array.isArray((parsedBody as { candidates?: unknown[] }).candidates)
      ? ((
          parsedBody as {
            candidates: Array<{
              content?: {
                parts?: Array<{ text?: unknown; thought?: unknown }>
              }
            }>
          }
        ).candidates[0]?.content?.parts ?? [])
      : []

  const outputPart =
    parts.find(
      (part) =>
        part.thought !== true &&
        typeof part.text === 'string' &&
        part.text.trim().length > 0,
    ) ??
    parts.find(
      (part) => typeof part.text === 'string' && part.text.trim().length > 0,
    )

  const candidateText =
    typeof outputPart?.text === 'string' ? outputPart.text : null

  if (typeof candidateText !== 'string' || !candidateText.trim()) {
    throw new GeminiAttemptError(
      'Gemini tidak mengembalikan hasil pembacaan media',
      true,
    )
  }

  let jsonResult: unknown
  try {
    jsonResult = JSON.parse(stripJsonCodeFences(candidateText)) as unknown
  } catch {
    throw new GeminiAttemptError('Format output AI tidak valid', false)
  }

  return {
    source_type: params.sourceType,
    transactions: sanitizeGeminiTransactions(jsonResult),
  }
}

export async function parseMediaWithGemini(params: {
  buffer: Buffer
  mimeType: string
  sourceType: MediaSourceType
  todayIsoDate: string
}): Promise<ParseMediaResult> {
  const { apiKey, models } = getGeminiConfig()
  const promptText = buildPrompt(params.sourceType, params.todayIsoDate)
  const base64Data = params.buffer.toString('base64')

  let lastError: Error | null = null

  for (let i = 0; i < models.length; i++) {
    const candidateModel = models[i]
    const hasMoreFallbacks = i < models.length - 1
    const timeoutMs = hasMoreFallbacks ? 25_000 : 40_000

    try {
      return await callGeminiSingleModel({
        apiKey,
        model: candidateModel,
        promptText,
        mimeType: params.mimeType,
        base64Data,
        sourceType: params.sourceType,
        timeoutMs,
      })
    } catch (err) {
      if (err instanceof GeminiAttemptError) {
        lastError = err
        if (err.retryable && hasMoreFallbacks) {
          continue
        }
        throw new Error(err.message)
      }
      throw err
    }
  }

  throw lastError ?? new Error('Gagal memproses media dengan Gemini')
}
