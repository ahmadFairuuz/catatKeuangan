import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAuth } from '../../../server/auth.js'
import {
  MAX_MEDIA_BYTES,
  normalizeMediaMimeType,
  parseMediaWithGemini,
} from '../../../server/gemini.js'
import { isValidIsoDate } from '../../../server/validation.js'

export const config = {
  api: {
    bodyParser: false,
  },
}

const MAX_MULTIPART_BYTES = MAX_MEDIA_BYTES + 256 * 1024

class PayloadTooLargeError extends Error {}

function getJakartaTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

async function readRawRequestBody(
  req: VercelRequest,
  maxBytes: number,
): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.byteLength > maxBytes) {
      throw new PayloadTooLargeError('Ukuran file melebihi batas maksimal 4MB')
    }
    return req.body
  }

  const chunks: Buffer[] = []
  let total = 0

  for await (const rawChunk of req) {
    const chunk = Buffer.isBuffer(rawChunk)
      ? rawChunk
      : Buffer.from(rawChunk as Uint8Array)
    total += chunk.byteLength
    if (total > maxBytes) {
      throw new PayloadTooLargeError('Ukuran file melebihi batas maksimal 4MB')
    }
    chunks.push(chunk)
  }

  return Buffer.concat(chunks)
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireAuth(req, res)) return

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const rawContentType = req.headers['content-type']
  const contentType = Array.isArray(rawContentType)
    ? rawContentType[0]
    : rawContentType

  if (
    typeof contentType !== 'string' ||
    !contentType.toLowerCase().includes('multipart/form-data')
  ) {
    return res.status(400).json({ error: 'Content-Type harus multipart/form-data' })
  }

  try {
    const rawBuffer = await readRawRequestBody(req, MAX_MULTIPART_BYTES)
    const formData = await new Response(new Uint8Array(rawBuffer), {
      headers: { 'content-type': contentType },
    }).formData()

    const mediaEntry = formData.get('media')
    if (!isUploadedBlob(mediaEntry) || mediaEntry.size <= 0) {
      return res.status(400).json({ error: 'File media wajib diunggah' })
    }

    if (mediaEntry.size > MAX_MEDIA_BYTES) {
      return res
        .status(413)
        .json({ error: 'Ukuran file melebihi batas maksimal 4MB' })
    }

    const fileName =
      typeof mediaEntry.name === 'string' ? mediaEntry.name : ''
    const fileType =
      typeof mediaEntry.type === 'string' ? mediaEntry.type : ''

    const normalized = normalizeMediaMimeType(fileType, fileName)
    if (!normalized) {
      return res.status(400).json({
        error:
          'Format file tidak didukung. Gunakan JPG, PNG, WEBP, WEBM, MP4, M4A, MP3, atau OGG.',
      })
    }

    const rawToday = formData.get('today')
    const todayIsoDate = isValidIsoDate(rawToday)
      ? rawToday
      : getJakartaTodayIso()

    const arrayBuffer = await mediaEntry.arrayBuffer()
    const fileBuffer = Buffer.from(arrayBuffer)

    const result = await parseMediaWithGemini({
      buffer: fileBuffer,
      mimeType: normalized.mimeType,
      sourceType: normalized.sourceType,
      todayIsoDate,
    })

    return res.status(200).json(result)
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return res.status(413).json({ error: err.message })
    }
    const message = err instanceof Error ? err.message : 'Gagal memproses media'
    return res.status(502).json({ error: message })
  }
}
