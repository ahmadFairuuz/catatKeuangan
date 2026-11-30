import { useMemo, useState } from 'react'
import { ApiError } from '../lib/api'
import { formatRupiah, getTodayIsoDate } from '../lib/format'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type AiMediaSourceType,
  type ParsedAiTransaction,
  type TransactionCategory,
  type TransactionPayload,
  type Wallet,
} from '../types/finance'
import { PlusIcon, SparklesIcon, TrashIcon, XIcon } from './Icons'

interface AiReviewModalProps {
  sourceType: AiMediaSourceType
  initialItems: ParsedAiTransaction[]
  wallets: Wallet[]
  onSaveAll: (payloads: TransactionPayload[]) => Promise<void>
  onClose: () => void
}

interface DraftItem {
  key: string
  type: 'expense' | 'income'
  walletId: string
  title: string
  amountRaw: string
  category: TransactionCategory
  date: string
  notes: string
}

function makeDraftKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function getEditableCategories(
  type: 'expense' | 'income',
  current: TransactionCategory,
): TransactionCategory[] {
  const base = type === 'income' ? [...INCOME_CATEGORIES] : [...EXPENSE_CATEGORIES]
  if (!base.includes(current)) {
    return [current, ...base]
  }
  return base
}

export function AiReviewModal({
  sourceType,
  initialItems,
  wallets,
  onSaveAll,
  onClose,
}: AiReviewModalProps) {
  const initialDefaultWalletId = wallets[0]?.id ?? ''
  const [defaultWalletId, setDefaultWalletId] = useState(initialDefaultWalletId)

  const [drafts, setDrafts] = useState<DraftItem[]>(() =>
    initialItems.map((item) => ({
      key: makeDraftKey(),
      type: item.type === 'income' ? 'income' : 'expense',
      walletId: initialDefaultWalletId,
      title: item.title,
      amountRaw: String(item.amount),
      category: item.category,
      date: item.date || getTodayIsoDate(),
      notes: '',
    })),
  )

  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const totalNominal = useMemo(() => {
    let sum = 0
    for (const item of drafts) {
      const n = Number(item.amountRaw)
      if (Number.isFinite(n) && n > 0) {
        sum += Math.round(n)
      }
    }
    return sum
  }, [drafts])

  function handleApplyDefaultWallet(nextWalletId: string) {
    setDefaultWalletId(nextWalletId)
    setDrafts((prev) => prev.map((d) => ({ ...d, walletId: nextWalletId })))
  }

  function updateDraft(key: string, patch: Partial<DraftItem>) {
    setDrafts((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    )
  }

  function handleDraftTypeChange(
    key: string,
    nextType: 'expense' | 'income',
    currentCategory: TransactionCategory,
  ) {
    let nextCategory = currentCategory
    if (
      nextType === 'expense' &&
      (currentCategory === 'Gaji' ||
        currentCategory === 'Bonus' ||
        currentCategory === 'Transfer')
    ) {
      nextCategory = 'Makan & Minum'
    } else if (
      nextType === 'income' &&
      !INCOME_CATEGORIES.includes(currentCategory)
    ) {
      nextCategory = 'Gaji'
    }
    updateDraft(key, { type: nextType, category: nextCategory })
  }

  function removeDraft(key: string) {
    setDrafts((prev) => prev.filter((item) => item.key !== key))
    setError(null)
  }

  function addBlankDraft() {
    setDrafts((prev) => [
      ...prev,
      {
        key: makeDraftKey(),
        type: 'expense',
        walletId: defaultWalletId || wallets[0]?.id || '',
        title: '',
        amountRaw: '',
        category: 'Makan & Minum',
        date: getTodayIsoDate(),
        notes: '',
      },
    ])
    setError(null)
  }

  async function handleSaveAll() {
    if (drafts.length === 0) {
      setError('Tambahkan minimal 1 item transaksi sebelum menyimpan.')
      return
    }

    const payloads: TransactionPayload[] = []
    for (let i = 0; i < drafts.length; i++) {
      const item = drafts[i]
      const label = `Item #${i + 1}`

      if (!item.walletId) {
        setError(`${label}: Dompet wajib dipilih`)
        return
      }
      const trimmedTitle = item.title.trim()
      if (!trimmedTitle) {
        setError(`${label}: Judul transaksi wajib diisi`)
        return
      }
      const parsedAmount = Number(item.amountRaw)
      if (
        !item.amountRaw ||
        !Number.isSafeInteger(parsedAmount) ||
        parsedAmount <= 0
      ) {
        setError(`${label}: Nominal harus angka bulat > 0`)
        return
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
        setError(`${label}: Tanggal wajib valid`)
        return
      }

      payloads.push({
        walletId: item.walletId,
        destinationWalletId: null,
        type: item.type,
        title: trimmedTitle,
        category: item.category,
        amount: parsedAmount,
        date: item.date,
        notes: item.notes.trim() ? item.notes.trim() : null,
        source: sourceType,
      })
    }

    setSaving(true)
    setError(null)
    try {
      await onSaveAll(payloads)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Gagal menyimpan transaksi ke server')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-review-modal-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col rounded-t-2xl border border-zinc-800 bg-zinc-900 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 p-4 sm:p-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
              <SparklesIcon className="h-3.5 w-3.5" />
              <span>
                {sourceType === 'receipt'
                  ? 'Hasil Scan Struk'
                  : 'Hasil Rekaman Suara'}
              </span>
            </div>
            <h2
              id="ai-review-modal-title"
              className="mt-2 text-lg font-semibold text-zinc-100"
            >
              Review Sebelum Simpan ({drafts.length} item)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup modal review"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-zinc-800 bg-zinc-950/60 px-4 py-3 sm:px-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label
              htmlFor="ai-default-wallet"
              className="text-sm font-medium text-zinc-300"
            >
              Terapkan Dompet ke Semua Item
            </label>
            <select
              id="ai-default-wallet"
              value={defaultWalletId}
              onChange={(e) => handleApplyDefaultWallet(e.target.value)}
              disabled={saving}
              className="min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none sm:w-64"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatRupiah(w.currentBalance)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          {drafts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-950/50 p-6 text-center text-base text-zinc-400">
              Semua item telah dihapus. Tambah item baru atau tutup modal ini.
            </div>
          ) : (
            drafts.map((item, idx) => {
              const previewAmount = Number(item.amountRaw || '0')
              const categoryOptions = getEditableCategories(
                item.type,
                item.category,
              )

              return (
                <div
                  key={item.key}
                  className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-300">
                        #{idx + 1}
                      </span>
                      <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleDraftTypeChange(
                              item.key,
                              'expense',
                              item.category,
                            )
                          }
                          disabled={saving}
                          className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                            item.type === 'expense'
                              ? 'bg-amber-500 text-zinc-950'
                              : 'text-zinc-300'
                          }`}
                        >
                          Pengeluaran
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleDraftTypeChange(
                              item.key,
                              'income',
                              item.category,
                            )
                          }
                          disabled={saving}
                          className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                            item.type === 'income'
                              ? 'bg-amber-500 text-zinc-950'
                              : 'text-zinc-300'
                          }`}
                        >
                          Pemasukan
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeDraft(item.key)}
                      disabled={saving}
                      aria-label={`Hapus item ${idx + 1}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-400 transition hover:border-red-500/40 hover:text-red-300"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Judul / Merchant
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={item.title}
                        onChange={(e) =>
                          updateDraft(item.key, { title: e.target.value })
                        }
                        disabled={saving}
                        className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Nominal (Rp)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={item.amountRaw}
                        onChange={(e) =>
                          updateDraft(item.key, {
                            amountRaw: e.target.value.replace(/\D/g, ''),
                          })
                        }
                        disabled={saving}
                        className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base font-semibold text-amber-400 tabular-nums focus:border-amber-400 focus:outline-none"
                      />
                      <p className="mt-1 text-xs text-amber-400 tabular-nums">
                        {item.amountRaw
                          ? formatRupiah(
                              Number.isFinite(previewAmount) ? previewAmount : 0,
                            )
                          : 'Rp 0'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Dompet
                      </label>
                      <select
                        value={item.walletId}
                        onChange={(e) =>
                          updateDraft(item.key, { walletId: e.target.value })
                        }
                        disabled={saving}
                        className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
                      >
                        {wallets.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Kategori
                      </label>
                      <select
                        value={item.category}
                        onChange={(e) =>
                          updateDraft(item.key, {
                            category: e.target.value as TransactionCategory,
                          })
                        }
                        disabled={saving}
                        className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
                      >
                        {categoryOptions.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Tanggal
                      </label>
                      <input
                        type="date"
                        value={item.date}
                        onChange={(e) =>
                          updateDraft(item.key, { date: e.target.value })
                        }
                        disabled={saving}
                        className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-400">
                      Catatan (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      value={item.notes}
                      onChange={(e) =>
                        updateDraft(item.key, { notes: e.target.value })
                      }
                      placeholder="Tambahkan catatan jika perlu"
                      disabled={saving}
                      className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base text-zinc-100 placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>
              )
            })
          )}

          <button
            type="button"
            onClick={addBlankDraft}
            disabled={saving}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/60 px-4 py-2 text-base font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Tambah Item Manual</span>
          </button>
        </div>

        <div className="border-t border-zinc-800 bg-zinc-900 p-4 sm:p-5">
          {error && (
            <div
              role="alert"
              className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-zinc-400">
                Total Nominal ({drafts.length} item)
              </p>
              <p className="text-lg font-semibold text-amber-400 tabular-nums">
                {formatRupiah(totalNominal)}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="min-h-[48px] flex-1 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-base font-medium text-zinc-200 transition hover:bg-zinc-700 sm:flex-initial"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAll()}
                disabled={saving || drafts.length === 0}
                className="min-h-[48px] flex-1 rounded-xl bg-amber-500 px-5 py-2.5 text-base font-semibold text-zinc-950 transition hover:bg-amber-400 active:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial"
              >
                {saving
                  ? 'Menyimpan...'
                  : `Simpan Semua (${drafts.length})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
