export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 // 4 MB

interface DecodedImage {
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}

async function decodeImageFile(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      }
    } catch {
      // Fallback ke HTMLImageElement jika format tidak didukung createImageBitmap
    }
  }

  const objectUrl = URL.createObjectURL(file)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Gagal membaca file gambar'))
    }
    img.src = objectUrl
  })
}

async function renderCompressedJpeg(
  decoded: DecodedImage,
  maxWidth: number,
  quality: number,
): Promise<Blob> {
  const scale = decoded.width > maxWidth ? maxWidth / decoded.width : 1
  const targetWidth = Math.max(1, Math.round(decoded.width * scale))
  const targetHeight = Math.max(1, Math.round(decoded.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Browser tidak mendukung HTML5 Canvas untuk kompresi foto')
  }

  // Isi background putih untuk gambar PNG/WebP transparan sebelum konversi ke JPEG
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, targetWidth, targetHeight)
  ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight)

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengompres foto struk'))
          return
        }
        resolve(blob)
      },
      'image/jpeg',
      quality,
    )
  })
}

export async function compressReceiptImage(
  file: File,
  maxWidth = 1024,
  quality = 0.8,
): Promise<File> {
  const decoded = await decodeImageFile(file)
  try {
    let blob = await renderCompressedJpeg(decoded, maxWidth, quality)
    if (blob.size > MAX_UPLOAD_BYTES) {
      blob = await renderCompressedJpeg(decoded, 800, 0.65)
    }
    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new Error('Ukuran foto terlalu besar setelah dikompres (maks 4MB)')
    }
    return new File([blob], 'receipt.jpg', { type: 'image/jpeg' })
  } finally {
    decoded.cleanup()
  }
}

export function getSupportedAudioFormat(): {
  mimeType: string
  extension: string
} | null {
  if (typeof MediaRecorder === 'undefined') {
    return null
  }

  const candidates: Array<{ mimeType: string; extension: string }> = [
    { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
    { mimeType: 'audio/webm', extension: 'webm' },
    { mimeType: 'audio/mp4;codecs=mp4a.40.2', extension: 'm4a' },
    { mimeType: 'audio/mp4', extension: 'm4a' },
    { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
  ]

  if (typeof MediaRecorder.isTypeSupported === 'function') {
    for (const candidate of candidates) {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate
      }
    }
  }

  return { mimeType: '', extension: 'webm' }
}

export function resolveAudioExtension(
  mimeType: string,
  fallbackExtension: string,
): string {
  const lower = mimeType.toLowerCase()
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a'
  if (lower.includes('webm')) return 'webm'
  if (lower.includes('ogg')) return 'ogg'
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3'
  return fallbackExtension
}

export function formatRecordingSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const mins = String(Math.floor(safe / 60)).padStart(2, '0')
  const secs = String(safe % 60).padStart(2, '0')
  return `${mins}:${secs}`
}
