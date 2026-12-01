import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ApiError, parseMediaTransactions } from '../lib/api'
import { getTodayIsoDate } from '../lib/format'
import {
  compressReceiptImage,
  formatRecordingSeconds,
  getSupportedAudioFormat,
  MAX_UPLOAD_BYTES,
  resolveAudioExtension,
} from '../lib/media'
import type { ParsedMediaResponse } from '../types/finance'
import {
  CameraIcon,
  ImageIcon,
  MicIcon,
  SparklesIcon,
  StopIcon,
} from './Icons'

interface AiCaptureBarProps {
  disabled: boolean
  onParsed: (result: ParsedMediaResponse) => void
  onNeedWallet?: () => void
  onUnauthorized?: () => void
}

type CaptureStatus = 'idle' | 'compressing' | 'recording' | 'uploading'

const MAX_RECORD_SECONDS = 60

export function AiCaptureBar({
  disabled,
  onParsed,
  onNeedWallet,
  onUnauthorized,
}: AiCaptureBarProps) {
  const [status, setStatus] = useState<CaptureStatus>('idle')
  const [statusNote, setStatusNote] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [recordSeconds, setRecordSeconds] = useState(0)

  const cameraInputRef = useRef<HTMLInputElement | null>(null)
  const galleryInputRef = useRef<HTMLInputElement | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const cancelRecordRef = useRef(false)

  function stopStreamTracks() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
  }

  function clearRecordTimer() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      clearRecordTimer()
      cancelRecordRef.current = true
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop()
        } catch {
          // Abaikan jika recorder sudah berhenti saat unmount
        }
      }
      stopStreamTracks()
    }
  }, [])

  function handleUploadError(err: unknown, fallback: string) {
    if (err instanceof ApiError && err.status === 401) {
      onUnauthorized?.()
      return
    }
    if (err instanceof ApiError || err instanceof Error) {
      setError(err.message)
    } else {
      setError(fallback)
    }
  }

  async function processImageFile(file: File) {
    setError(null)
    setStatus('compressing')
    setStatusNote('Mengompres foto struk...')

    try {
      const compressed = await compressReceiptImage(file, 1024, 0.8)
      setStatus('uploading')
      setStatusNote('AI sedang membaca struk...')

      const result = await parseMediaTransactions(compressed, getTodayIsoDate())
      if (result.transactions.length === 0) {
        setError(
          'AI tidak menemukan transaksi pada foto ini. Coba foto ulang yang lebih jelas atau catat manual.',
        )
        return
      }
      onParsed(result)
    } catch (err) {
      handleUploadError(err, 'Gagal memproses foto struk')
    } finally {
      setStatus('idle')
      setStatusNote('')
    }
  }

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || disabled || status !== 'idle') return
    void processImageFile(file)
  }

  async function uploadAudioBlob(blob: Blob, fallbackExtension: string) {
    if (blob.size <= 0) {
      setError('Rekaman suara kosong. Coba rekam ulang.')
      setStatus('idle')
      setStatusNote('')
      return
    }

    if (blob.size > MAX_UPLOAD_BYTES) {
      setError('Ukuran rekaman suara melebihi batas 4MB.')
      setStatus('idle')
      setStatusNote('')
      return
    }

    const rawMime = blob.type || `audio/${fallbackExtension}`
    const cleanMime = rawMime.split(';')[0]?.trim().toLowerCase() || 'audio/webm'
    const ext = resolveAudioExtension(cleanMime, fallbackExtension)
    const audioFile = new File([blob], `voice.${ext}`, { type: cleanMime })

    setStatus('uploading')
    setStatusNote('AI sedang menganalisis rekaman suara...')

    try {
      const result = await parseMediaTransactions(audioFile, getTodayIsoDate())
      if (result.transactions.length === 0) {
        setError(
          'Suara tidak mengandung transaksi yang jelas. Coba sebutkan nominal dan keterangannya.',
        )
        return
      }
      onParsed(result)
    } catch (err) {
      handleUploadError(err, 'Gagal memproses rekaman suara')
    } finally {
      setStatus('idle')
      setStatusNote('')
    }
  }

  async function startVoiceRecording() {
    if (disabled || status !== 'idle') return

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Browser ini tidak mendukung akses mikrofon.')
      return
    }

    const format = getSupportedAudioFormat()
    if (!format) {
      setError('Browser ini tidak mendukung perekaman suara.')
      return
    }

    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []
      cancelRecordRef.current = false

      const recorder = format.mimeType
        ? new MediaRecorder(stream, { mimeType: format.mimeType })
        : new MediaRecorder(stream)
      recorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.onerror = () => {
        clearRecordTimer()
        stopStreamTracks()
        recorderRef.current = null
        setStatus('idle')
        setError('Terjadi gangguan saat merekam suara.')
      }

      recorder.onstop = () => {
        clearRecordTimer()
        const recordedType =
          recorder.mimeType || format.mimeType || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type: recordedType })
        chunksRef.current = []
        recorderRef.current = null
        stopStreamTracks()

        if (cancelRecordRef.current) {
          setStatus('idle')
          setStatusNote('')
          return
        }

        void uploadAudioBlob(blob, format.extension)
      }

      recorder.start()
      setRecordSeconds(0)
      setStatus('recording')

      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          const next = prev + 1
          if (next >= MAX_RECORD_SECONDS) {
            if (
              recorderRef.current &&
              recorderRef.current.state !== 'inactive'
            ) {
              recorderRef.current.stop()
            }
          }
          return next
        })
      }, 1000)
    } catch {
      stopStreamTracks()
      setStatus('idle')
      setError('Izin mikrofon ditolak atau tidak tersedia.')
    }
  }

  function finishRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      cancelRecordRef.current = false
      recorderRef.current.stop()
    }
  }

  function cancelRecording() {
    cancelRecordRef.current = true
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    } else {
      clearRecordTimer()
      stopStreamTracks()
      setStatus('idle')
    }
  }

  const isBusy = status === 'compressing' || status === 'uploading'

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3 sm:p-5">
      <div className="mb-2.5 flex items-start justify-between gap-3 sm:mb-3">
        <div>
          <div className="flex items-center gap-2 text-amber-400">
            <SparklesIcon className="h-4 w-4" />
            <span className="text-sm font-semibold tracking-tight">
              Catat Cepat dengan AI
            </span>
          </div>
          <p className="mt-0.5 hidden text-sm text-zinc-400 sm:block">
            Scan struk belanja atau ucapkan pengeluaran sekaligus, lalu review sebelum disimpan.
          </p>
        </div>
      </div>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileInputChange}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {disabled ? (
        <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-950/60 p-3 text-sm text-zinc-400">
          <span>Buat minimal 1 dompet terlebih dahulu untuk menggunakan Scan Struk & Voice AI. </span>
          {onNeedWallet && (
            <button
              type="button"
              onClick={onNeedWallet}
              className="font-semibold text-amber-400 underline"
            >
              Buat Dompet
            </button>
          )}
        </div>
      ) : status === 'recording' ? (
        <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="h-3 w-3 animate-pulse rounded-full bg-amber-400" />
              <span className="text-base font-medium text-zinc-100">
                Merekam suara...
              </span>
            </div>
            <span className="text-base font-semibold text-amber-400 tabular-nums">
              {formatRecordingSeconds(recordSeconds)} /{' '}
              {formatRecordingSeconds(MAX_RECORD_SECONDS)}
            </span>
          </div>
          <p className="text-xs text-zinc-300">
            Contoh: &ldquo;Tadi beli kopi 22 ribu, isi bensin 35 ribu, parkir goceng&rdquo;
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={cancelRecording}
              className="min-h-[44px] flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base font-medium text-zinc-200 transition hover:bg-zinc-800"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={finishRecording}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-base font-semibold text-zinc-950 transition hover:bg-amber-400"
            >
              <StopIcon className="h-4 w-4" />
              <span>Selesai & Proses</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={isBusy}
            className="inline-flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-xs font-medium text-zinc-100 transition hover:border-amber-500/60 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:flex-row sm:gap-2 sm:px-4 sm:py-2.5 sm:text-base"
          >
            <CameraIcon className="h-4 w-4 text-amber-400 sm:h-5 sm:w-5" />
            <span className="sm:hidden">Struk</span>
            <span className="hidden sm:inline">Scan Struk</span>
          </button>

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            disabled={isBusy}
            className="inline-flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-xs font-medium text-zinc-100 transition hover:border-amber-500/60 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:flex-row sm:gap-2 sm:px-4 sm:py-2.5 sm:text-base"
          >
            <ImageIcon className="h-4 w-4 text-amber-400 sm:h-5 sm:w-5" />
            <span className="sm:hidden">Galeri</span>
            <span className="hidden sm:inline">Pilih Galeri</span>
          </button>

          <button
            type="button"
            onClick={() => void startVoiceRecording()}
            disabled={isBusy}
            className="inline-flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl bg-amber-500 px-2 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 active:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:flex-row sm:gap-2 sm:px-4 sm:py-2.5 sm:text-base"
          >
            <MicIcon className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="sm:hidden">Suara</span>
            <span className="hidden sm:inline">Rekam Suara</span>
          </button>
        </div>
      )}

      {isBusy && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-amber-300"
        >
          {statusNote}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
        >
          {error}
        </div>
      )}
    </div>
  )
}
