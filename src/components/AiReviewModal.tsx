import { useMemo, useState } from 'react'
import { ApiError } from '../lib/api'
import { formatRupiah, getTodayIsoDate } from '../lib/format'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type AiMediaSourceType,
  type ParsedAiTransaction,
  type TransactionCategory,
  type TransactionLineItem,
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

interface DraftLineItem {
  key: string
  name: string
  qtyRaw: string
  priceRaw: string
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
  items: DraftLineItem[]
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

function sumLineItemPrices(lines: DraftLineItem[]): number {
  let sum = 0
  for (const line of lines) {
    const p = Number(line.priceRaw)
    if (Number.isFinite(p) && p > 0) {
      sum += Math.round(p)
    }
  }
  return sum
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
      items: (item.items ?? []).map((line) => ({
        key: makeDraftKey(),
        name: line.name,
        qtyRaw: String(line.qty),
        priceRaw: String(line.price),
      })),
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
        items: [],
      },
    ])
    setError(null)
  }

  function updateLineItem(
    draftKey: string,
    lineKey: string,
    patch: Partial<DraftLineItem>,
  ) {
    setDrafts((prev) =>
      prev.map((draft) => {
        if (draft.key !== draftKey) return draft
        const nextItems = draft.items.map((line) =>
          line.key === lineKey ? { ...line, ...patch } : line,
        )
        const nextSum = sumLineItemPrices(nextItems)
        return {
          ...draft,
          items: nextItems,
          amountRaw: nextSum > 0 ? String(nextSum) : draft.amountRaw,
        }
      }),
    )
  }

  function addLineItem(draftKey: string) {
    setDrafts((prev) =>
      prev.map((draft) => {
        if (draft.key !== draftKey) return draft
        return {
          ...draft,
          items: [
            ...draft.items,
            {
              key: makeDraftKey(),
              name: '',
              qtyRaw: '1',
              priceRaw: '',
            },
          ],
        }
      }),
    )
  }

  function removeLineItem(draftKey: string, lineKey: string) {
    setDrafts((prev) =>
      prev.map((draft) => {
        if (draft.key !== draftKey) return draft
        const nextItems = draft.items.filter((line) => line.key !== lineKey)
        const nextSum = sumLineItemPrices(nextItems)
        return {
          ...draft,
          items: nextItems,
          amountRaw:
            nextItems.length > 0 && nextSum > 0
              ? String(nextSum)
              : draft.amountRaw,
        }
      }),
    )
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

      const validLineItems: TransactionLineItem[] = []
      for (let j = 0; j < item.items.length; j++) {
        const line = item.items[j]
        const lineLabel = `${label} (Rincian #${j + 1})`
        const trimmedName = line.name.trim()
        if (!trimmedName) {
          setError(`${lineLabel}: Nama barang wajib diisi`)
          return
        }
        const parsedQty = line.qtyRaw === '' ? 1 : Number(line.qtyRaw)
        if (
          !Number.isSafeInteger(parsedQty) ||
          parsedQty < 1 ||
          parsedQty > 9999
        ) {
          setError(`${lineLabel}: Qty harus angka bulat 1-9999`)
          return
        }
        const parsedPrice = Number(line.priceRaw)
        if (
          !line.priceRaw ||
          !Number.isSafeInteger(parsedPrice) ||
          parsedPrice <= 0
        ) {
          setError(`${lineLabel}: Harga item harus angka bulat > 0`)
          return
        }
        validLineItems.push({
          name: trimmedName,
          qty: parsedQty,
          price: parsedPrice,
        })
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
        items: validLineItems.length > 0 ? validLineItems : null,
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
              Review Sebelum Simpan ({drafts.length} transaksi)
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
                      aria-label={`Hapus transaksi ${idx + 1}`}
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
                        Total Nominal (Rp)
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

                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-300">
                        Rincian Pecahan Item ({item.items.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => addLineItem(item.key)}
                        disabled={saving}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
                      >
                        <PlusIcon className="h-3.5 w-3.5" />
                        <span>Tambah Rincian</span>
                      </button>
                    </div>

                    {item.items.length === 0 ? (
                      <p className="text-xs text-zinc-500">
                        Belum ada rincian pecahan item (opsional).
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {item.items.map((line, lineIdx) => (
                          <div
                            key={line.key}
                            className="grid grid-cols-12 items-center gap-2"
                          >
                            <input
                              type="text"
                              aria-label={`Nama rincian ${lineIdx + 1}`}
                              maxLength={120}
                              value={line.name}
                              onChange={(e) =>
                                updateLineItem(item.key, line.key, {
                                  name: e.target.value,
                                })
                              }
                              placeholder="Nama item"
                              disabled={saving}
                              className="col-span-12 min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 placeholder-zinc-500 focus:border-amber-400 focus:outline-none sm:col-span-6"
                            />
                            <input
                              type="text"
                              aria-label={`Qty rincian ${lineIdx + 1}`}
                              inputMode="numeric"
                              value={line.qtyRaw}
                              onChange={(e) =>
                                updateLineItem(item.key, line.key, {
                                  qtyRaw: e.target.value.replace(/\D/g, ''),
                                })
                              }
                              placeholder="Qty"
                              disabled={saving}
                              className="col-span-3 min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-center text-base text-zinc-100 tabular-nums placeholder-zinc-500 focus:border-amber-400 focus:outline-none sm:col-span-2"
                            />
                            <input
                              type="text"
                              aria-label={`Harga rincian ${lineIdx + 1}`}
                              inputMode="numeric"
                              value={line.priceRaw}
                              onChange={(e) =>
                                updateLineItem(item.key, line.key, {
                                  priceRaw: e.target.value.replace(/\D/g, ''),
                                })
                              }
                              placeholder="Harga"
                              disabled={saving}
                              className="col-span-7 min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base font-medium text-amber-400 tabular-nums placeholder-zinc-500 focus:border-amber-400 focus:outline-none sm:col-span-3"
                            />
                            <button
                              type="button"
                              onClick={() => removeLineItem(item.key, line.key)}
                              disabled={saving}
                              aria-label={`Hapus rincian ${lineIdx + 1}`}
                              className="col-span-2 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-400 transition hover:border-red-500/40 hover:text-red-300 sm:col-span-1"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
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
            <span>Tambah Transaksi Manual</span>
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
                Total Nominal ({drafts.length} transaksi)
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
