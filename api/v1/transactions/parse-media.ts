import {
  checkAiParseRateLimit,
  getRequestClientIp,
  isAuthenticatedRequest,
  isSameOriginRequest,
} from '../../../server/auth.js'
import {
  MAX_MEDIA_BYTES,
  normalizeMediaMimeType,
  parseMediaWithGemini,
} from '../../../server/gemini.js'
import { isValidIsoDate } from '../../../server/validation.js'

const MAX_MULTIPART_BYTES = MAX_MEDIA_BYTES + 256 * 1024

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function getJakartaTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

interface UploadedBlobLike {
  name?: unknown
  type?: unknown
  size: number
  arrayBuffer: () => Promise<ArrayBuffer>
}

function isUploadedBlob(value: unknown): value is UploadedBlobLike {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<UploadedBlobLike>
  return (
    typeof candidate.size === 'number' &&
    typeof candidate.arrayBuffer === 'function'
  )
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Permintaan lintas origin ditolak' }, 403)
  }

  if (!isAuthenticatedRequest(request)) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  const rateLimit = checkAiParseRateLimit(getRequestClientIp(request))
  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({
        error: `Terlalu banyak permintaan AI. Tunggu ${rateLimit.retryAfterSeconds} detik lagi.`,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': String(rateLimit.retryAfterSeconds),
        },
      },
    )
  }

  const contentType = request.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return jsonResponse(
      { error: 'Content-Type harus multipart/form-data' },
      400,
    )
  }

  const rawContentLength = request.headers.get('content-length')
  if (rawContentLength) {
    const contentLength = Number(rawContentLength)
    if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
      return jsonResponse(
        { error: 'Ukuran file melebihi batas maksimal 4MB' },
        413,
      )
    }
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return jsonResponse(
      { error: 'Gagal membaca data form upload' },
      400,
    )
  }

  const mediaEntry = formData.get('media')
  if (!isUploadedBlob(mediaEntry) || mediaEntry.size <= 0) {
    return jsonResponse({ error: 'File media wajib diunggah' }, 400)
  }

  if (mediaEntry.size > MAX_MEDIA_BYTES) {
    return jsonResponse(
      { error: 'Ukuran file melebihi batas maksimal 4MB' },
      413,
    )
  }

  const fileName =
    typeof mediaEntry.name === 'string' ? mediaEntry.name : ''
  const fileType =
    typeof mediaEntry.type === 'string' ? mediaEntry.type : ''

  const normalized = normalizeMediaMimeType(fileType, fileName)
  if (!normalized) {
    return jsonResponse(
      {
        error:
          'Format file tidak didukung. Gunakan JPG, PNG, WEBP, WEBM, MP4, M4A, MP3, atau OGG.',
      },
      400,
    )
  }

  const rawToday = formData.get('today')
  const todayIsoDate = isValidIsoDate(rawToday)
    ? rawToday
    : getJakartaTodayIso()

  try {
    const arrayBuffer = await mediaEntry.arrayBuffer()
    const fileBuffer = Buffer.from(arrayBuffer)

    const result = await parseMediaWithGemini({
      buffer: fileBuffer,
      mimeType: normalized.mimeType,
      sourceType: normalized.sourceType,
      todayIsoDate,
    })

    return jsonResponse(result, 200)
  } catch (err) {
    console.error('[api/v1/transactions/parse-media]', err)
    const rawMsg = err instanceof Error ? err.message : ''
    const isSafeUserMsg =
      rawMsg.includes('Batas pemakaian Gemini API') ||
      rawMsg.includes('melebihi batas waktu') ||
      rawMsg.includes('Format output AI tidak valid') ||
      rawMsg.includes('tidak mengembalikan hasil')
    const publicMessage = isSafeUserMsg
      ? rawMsg
      : 'Gagal memproses media, silakan coba beberapa saat lagi.'
    return jsonResponse({ error: publicMessage }, 502)
  }
}
