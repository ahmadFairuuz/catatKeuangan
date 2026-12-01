import { useState, type FormEvent } from 'react'
import { ApiError } from '../lib/api'
import { formatRupiah, getTodayIsoDate } from '../lib/format'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABELS,
  type Transaction,
  type TransactionCategory,
  type TransactionPayload,
  type TransactionType,
  type Wallet,
} from '../types/finance'
import { WalletIcon } from './Icons'

interface TransactionFormProps {
  wallets: Wallet[]
  initialTransaction?: Transaction
  onSubmit: (payload: TransactionPayload) => Promise<void>
  onCancel?: () => void
  onGoToWallets?: () => void
}

function getCategoryOptions(
  type: TransactionType,
  currentCategory: TransactionCategory,
): TransactionCategory[] {
  if (type === 'transfer') return ['Transfer']
  const base = type === 'income' ? [...INCOME_CATEGORIES] : [...EXPENSE_CATEGORIES]
  if (!base.includes(currentCategory)) {
    return [currentCategory, ...base]
  }
  return base
}

export function TransactionForm({
  wallets,
  initialTransaction,
  onSubmit,
  onCancel,
  onGoToWallets,
}: TransactionFormProps) {
  const isEditing = Boolean(initialTransaction)

  const [type, setType] = useState<TransactionType>(
    initialTransaction?.type ?? 'expense',
  )
  const [walletId, setWalletId] = useState<string>(
    initialTransaction?.walletId ?? wallets[0]?.id ?? '',
  )
  const [destinationWalletId, setDestinationWalletId] = useState<string>(
    initialTransaction?.destinationWalletId ?? wallets[1]?.id ?? '',
  )
  const [title, setTitle] = useState(initialTransaction?.title ?? '')
  const [category, setCategory] = useState<TransactionCategory>(
    initialTransaction?.category ?? 'Makan & Minum',
  )
  const [amountRaw, setAmountRaw] = useState(
    initialTransaction ? String(initialTransaction.amount) : '',
  )
  const [date, setDate] = useState(
    initialTransaction?.date ?? getTodayIsoDate(),
  )
  const [notes, setNotes] = useState(initialTransaction?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const effectiveWalletId =
    walletId && wallets.some((w) => w.id === walletId)
      ? walletId
      : (wallets[0]?.id ?? '')
  const effectiveDestinationWalletId =
    destinationWalletId &&
    destinationWalletId !== effectiveWalletId &&
    wallets.some((w) => w.id === destinationWalletId)
      ? destinationWalletId
      : (wallets.find((w) => w.id !== effectiveWalletId)?.id ?? '')

  function handleTypeChange(nextType: TransactionType) {
    setType(nextType)
    setError(null)
    if (nextType === 'expense') {
      if (!EXPENSE_CATEGORIES.includes(category)) {
        setCategory('Makan & Minum')
      }
    } else if (nextType === 'income') {
      if (!INCOME_CATEGORIES.includes(category)) {
        setCategory('Gaji')
      }
    } else {
      setCategory('Transfer')
      if (!destinationWalletId || destinationWalletId === effectiveWalletId) {
        const alt = wallets.find((w) => w.id !== effectiveWalletId)
        setDestinationWalletId(alt?.id ?? '')
      }
    }
  }

  function handleSourceWalletChange(nextWalletId: string) {
    setWalletId(nextWalletId)
    if (type === 'transfer' && destinationWalletId === nextWalletId) {
      const alt = wallets.find((w) => w.id !== nextWalletId)
      setDestinationWalletId(alt?.id ?? '')
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!effectiveWalletId) {
      setError('Pilih dompet terlebih dahulu')
      return
    }
    if (type === 'transfer') {
      if (!effectiveDestinationWalletId) {
        setError('Pilih dompet tujuan transfer')
        return
      }
      if (effectiveDestinationWalletId === effectiveWalletId) {
        setError('Dompet tujuan harus berbeda dari dompet sumber')
        return
      }
    }

    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Judul transaksi wajib diisi')
      return
    }

    const parsedAmount = Number(amountRaw)
    if (!amountRaw || !Number.isSafeInteger(parsedAmount) || parsedAmount <= 0) {
      setError('Nominal wajib berupa angka bulat lebih dari 0')
      return
    }

    if (!date) {
      setError('Tanggal transaksi wajib diisi')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await onSubmit({
        walletId: effectiveWalletId,
        destinationWalletId:
          type === 'transfer' ? effectiveDestinationWalletId : null,
        type,
        title: trimmedTitle,
        category: type === 'transfer' ? 'Transfer' : category,
        amount: parsedAmount,
        date,
        notes: notes.trim() ? notes.trim() : null,
        items: type === 'transfer' ? null : (initialTransaction?.items ?? null),
        source: initialTransaction?.source ?? 'manual',
      })

      if (!isEditing) {
        setTitle('')
        setAmountRaw('')
        setNotes('')
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Gagal menyimpan transaksi')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (wallets.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/60 p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300">
          <WalletIcon className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-medium text-zinc-100">
          Dompet belum tersedia
        </h2>
        <p className="mt-1 text-base text-zinc-400">
          Buat minimal 1 dompet terlebih dahulu sebelum mencatat transaksi.
        </p>
        {onGoToWallets && (
          <button
            type="button"
            onClick={onGoToWallets}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-500 px-5 py-2.5 text-base font-semibold text-zinc-950 transition hover:bg-amber-400"
          >
            Buka Tab Dompet
          </button>
        )}
      </div>
    )
  }

  const parsedPreviewAmount = Number(amountRaw || '0')
  const categoryOptions = getCategoryOptions(type, category)
  const destinationOptions = wallets.filter((w) => w.id !== effectiveWalletId)

  return (
    <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
      <div>
        <span className="mb-1.5 block text-sm font-medium text-zinc-300">
          Jenis Transaksi
        </span>
        <div className="grid grid-cols-3 gap-2">
          {TRANSACTION_TYPES.map((txType) => {
            const active = type === txType
            return (
              <button
                key={txType}
                type="button"
                onClick={() => handleTypeChange(txType)}
                disabled={submitting}
                className={`min-h-[42px] rounded-xl border px-2 py-2 text-sm font-medium transition sm:min-h-[44px] sm:text-base ${
                  active
                    ? 'border-amber-500 bg-amber-500/15 text-amber-400'
                    : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                }`}
              >
                {TRANSACTION_TYPE_LABELS[txType]}
              </button>
            )
          })}
        </div>
      </div>

      {type === 'transfer' && wallets.length < 2 && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-300"
        >
          Mode Transfer membutuhkan minimal 2 dompet. Tambahkan dompet lain di tab Dompet.
        </div>
      )}

      <div>
        <label
          htmlFor="tx-amount"
          className="mb-1.5 block text-sm font-medium text-zinc-300"
        >
          Nominal (Rp)
        </label>
        <input
          id="tx-amount"
          type="text"
          inputMode="numeric"
          value={amountRaw}
          onChange={(e) => setAmountRaw(e.target.value.replace(/\D/g, ''))}
          placeholder="Contoh: 25000"
          disabled={submitting}
          className="min-h-[48px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-base font-semibold text-amber-400 tabular-nums placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
        />
        <p className="mt-1 text-sm text-amber-400 tabular-nums">
          {amountRaw
            ? formatRupiah(Number.isFinite(parsedPreviewAmount) ? parsedPreviewAmount : 0)
            : 'Rp 0'}
        </p>
      </div>

      <div>
        <label
          htmlFor="tx-title"
          className="mb-1.5 block text-sm font-medium text-zinc-300"
        >
          Judul / Keterangan
        </label>
        <input
          id="tx-title"
          type="text"
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            type === 'income'
              ? 'Contoh: Gaji Bulanan, Bonus Project'
              : type === 'transfer'
                ? 'Contoh: Topup GoPay dari BCA'
                : 'Contoh: Kopi Susu, Bensin Pertalite'
          }
          disabled={submitting}
          className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-base text-zinc-100 placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
        />
      </div>

      {type === 'transfer' ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            <div className="min-w-0">
              <label
                htmlFor="tx-wallet"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Dari Dompet
              </label>
              <select
                id="tx-wallet"
                value={effectiveWalletId}
                onChange={(e) => handleSourceWalletChange(e.target.value)}
                disabled={submitting}
                className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatRupiah(w.currentBalance)})
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="tx-destination-wallet"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Ke Dompet Tujuan
              </label>
              <select
                id="tx-destination-wallet"
                value={effectiveDestinationWalletId}
                onChange={(e) => setDestinationWalletId(e.target.value)}
                disabled={submitting || destinationOptions.length === 0}
                className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none disabled:opacity-60"
              >
                {destinationOptions.length === 0 ? (
                  <option value="">Tidak ada dompet lain</option>
                ) : (
                  destinationOptions.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatRupiah(w.currentBalance)})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            <div className="min-w-0">
              <label
                htmlFor="tx-date"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Tanggal
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={submitting}
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none sm:px-3.5"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="tx-category-transfer"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Kategori
              </label>
              <input
                id="tx-category-transfer"
                type="text"
                value="Transfer"
                disabled
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-base text-zinc-400"
              />
            </div>
          </div>
        </>
      ) : (
        <>
          <div>
            <label
              htmlFor="tx-wallet"
              className="mb-1.5 block text-sm font-medium text-zinc-300"
            >
              {type === 'income' ? 'Masuk ke Dompet' : 'Dari Dompet'}
            </label>
            <select
              id="tx-wallet"
              value={effectiveWalletId}
              onChange={(e) => handleSourceWalletChange(e.target.value)}
              disabled={submitting}
              className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatRupiah(w.currentBalance)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            <div className="min-w-0">
              <label
                htmlFor="tx-category"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Kategori
              </label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TransactionCategory)}
                disabled={submitting}
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none sm:px-3.5"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="tx-date"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Tanggal
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={submitting}
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none sm:px-3.5"
              />
            </div>
          </div>
        </>
      )}

      <div>
        <label
          htmlFor="tx-notes"
          className="mb-1.5 block text-sm font-medium text-zinc-300"
        >
          Catatan (Opsional)
        </label>
        <textarea
          id="tx-notes"
          rows={2}
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Tambahkan detail jika perlu"
          disabled={submitting}
          className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-base text-zinc-100 placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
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

      <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-base font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-60"
          >
            Batal
          </button>
        )}
        <button
          type="submit"
          disabled={submitting || (type === 'transfer' && wallets.length < 2)}
          className="min-h-[48px] rounded-xl bg-amber-500 px-6 py-2.5 text-base font-semibold text-zinc-950 transition hover:bg-amber-400 active:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? 'Menyimpan...'
            : isEditing
              ? 'Simpan Perubahan'
              : 'Simpan Transaksi'}
        </button>
      </div>
    </form>
  )
}
