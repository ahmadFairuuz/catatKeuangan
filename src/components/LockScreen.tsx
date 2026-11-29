import { useState, type FormEvent } from 'react'
import { ApiError, authLogin } from '../lib/api'
import { LockIcon } from './Icons'

interface LockScreenProps {
  onSuccess: () => void
}

export function LockScreen({ onSuccess }: LockScreenProps) {
  const [passcode, setPasscode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmed = passcode.trim()
    if (!trimmed) {
      setError('Masukkan passcode terlebih dahulu')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await authLogin(trimmed)
      onSuccess()
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Gagal terhubung ke server')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-8 text-zinc-100">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <LockIcon className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            CatatKeuangan
          </h1>
          <p className="mt-1 text-base text-zinc-400">
            Masukkan passcode untuk membuka dompet
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="passcode-input"
              className="mb-1.5 block text-sm font-medium text-zinc-300"
            >
              Passcode
            </label>
            <input
              id="passcode-input"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              autoFocus
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Masukkan passcode"
              disabled={submitting}
              className="min-h-[48px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-base text-zinc-100 placeholder-zinc-500 focus:border-amber-400 focus:outline-none disabled:opacity-60"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] w-full rounded-xl bg-amber-500 px-4 py-2.5 text-base font-semibold text-zinc-950 transition hover:bg-amber-400 active:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Memeriksa...' : 'Buka Aplikasi'}
          </button>
        </form>
      </div>
    </div>
  )
}
