import { useMemo, useState } from 'react'
import { ApiError } from '../lib/api'
import { formatDateId, formatRupiah, getCurrentYearMonth } from '../lib/format'
import {
  TRANSACTION_CATEGORIES,
  TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABELS,
  type Transaction,
  type TransactionCategory,
  type TransactionFilters,
  type TransactionPayload,
  type TransactionType,
  type Wallet,
} from '../types/finance'
import {
  ArrowDownIcon,
  ArrowSwapIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  FilterIcon,
  HistoryIcon,
  PencilIcon,
  TrashIcon,
  XIcon,
} from './Icons'
import { TransactionForm } from './TransactionForm'

interface HistorySectionProps {
  wallets: Wallet[]
  transactions: Transaction[]
  filters: TransactionFilters
  loading: boolean
  onChangeFilters: (next: TransactionFilters) => void
  onUpdateTransaction: (id: string, payload: TransactionPayload) => Promise<void>
  onDeleteTransaction: (id: string) => Promise<void>
}

export function HistorySection({
  wallets,
  transactions,
  filters,
  loading,
  onChangeFilters,
  onUpdateTransaction,
  onDeleteTransaction,
}: HistorySectionProps) {
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const walletNameMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w.name])),
    [wallets],
  )

  const summary = useMemo(() => {
    let totalIncome = 0
    let totalExpense = 0
    for (const tx of transactions) {
      if (tx.type === 'income') {
        totalIncome += tx.amount
      } else if (tx.type === 'expense') {
        totalExpense += tx.amount
      }
    }
    return { totalIncome, totalExpense }
  }, [transactions])

  const defaultMonth = getCurrentYearMonth()
  const activeFilterCount =
    Number(filters.month !== defaultMonth) +
    Number(filters.type !== '') +
    Number(filters.category !== '') +
    Number(filters.walletId !== '')
  const hasActiveFilter = activeFilterCount > 0

  function handleResetFilters() {
    onChangeFilters({
      month: defaultMonth,
      type: '',
      category: '',
      walletId: '',
    })
  }

  async function confirmDeleteTx() {
    if (!deletingTx) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await onDeleteTransaction(deletingTx.id)
      setDeletingTx(null)
    } catch (err) {
      if (err instanceof ApiError) {
        setDeleteError(err.message)
      } else {
        setDeleteError('Gagal menghapus transaksi')
      }
    } finally {
      setDeleting(false)
    }
  }

  function renderNominalPrefix(type: TransactionType): string {
    if (type === 'income') return '+'
    if (type === 'expense') return '-'
    return '-> '
  }

  function renderTypeIcon(type: TransactionType) {
    if (type === 'income') {
      return <ArrowUpIcon className="h-4 w-4 text-zinc-200" />
    }
    if (type === 'transfer') {
      return <ArrowSwapIcon className="h-4 w-4 text-amber-400" />
    }
    return <ArrowDownIcon className="h-4 w-4 text-zinc-300" />
  }

  return (
    <section className="space-y-3 sm:space-y-4">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            aria-expanded={mobileFiltersOpen}
            className="inline-flex min-h-[38px] items-center gap-2 text-sm font-medium text-zinc-300 sm:pointer-events-none"
          >
            <FilterIcon className="h-4 w-4 text-amber-400" />
            <span>Filter Riwayat</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300 sm:hidden">
                {activeFilterCount}
              </span>
            )}
            <ChevronDownIcon
              className={`h-4 w-4 text-zinc-400 transition-transform sm:hidden ${mobileFiltersOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[36px] rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700 sm:text-sm"
            >
              Reset Filter
            </button>
          )}
        </div>

        <div
          className={`${mobileFiltersOpen ? 'grid' : 'hidden sm:grid'} mt-3 grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4`}
        >
          <div className="flex gap-2">
            <input
              type="month"
              aria-label="Filter bulan"
              value={filters.month}
              onChange={(e) =>
                onChangeFilters({ ...filters, month: e.target.value })
              }
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  month: filters.month ? '' : defaultMonth,
                })
              }
              className="min-h-[44px] shrink-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
            >
              {filters.month ? 'Semua' : 'Bulan Ini'}
            </button>
          </div>

          <select
            aria-label="Filter tipe transaksi"
            value={filters.type}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                type: e.target.value as TransactionType | '',
              })
            }
            className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="">Semua Tipe</option>
            {TRANSACTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {TRANSACTION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter dompet"
            value={filters.walletId}
            onChange={(e) =>
              onChangeFilters({ ...filters, walletId: e.target.value })
            }
            className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="">Semua Dompet</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter kategori"
            value={filters.category}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                category: e.target.value as TransactionCategory | '',
              })
            }
            className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="">Semua Kategori</option>
            {TRANSACTION_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3">
        <div className="col-span-2 flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 md:col-span-1 md:block md:p-4">
          <p className="text-xs text-zinc-400 sm:text-sm">Jumlah Transaksi</p>
          <p className="text-sm font-semibold text-zinc-100 tabular-nums md:mt-1 md:text-xl">
            {loading ? '...' : `${transactions.length} transaksi`}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 p-3 sm:p-4">
          <p className="text-xs text-zinc-400 sm:text-sm">Pemasukan</p>
          <p className="mt-0.5 truncate text-base font-semibold text-amber-400 tabular-nums sm:mt-1 sm:text-xl">
            {loading ? '...' : formatRupiah(summary.totalIncome)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 p-3 sm:p-4">
          <p className="text-xs text-zinc-400 sm:text-sm">Pengeluaran</p>
          <p className="mt-0.5 truncate text-base font-semibold text-amber-400 tabular-nums sm:mt-1 sm:text-xl">
            {loading ? '...' : formatRupiah(summary.totalExpense)}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center text-base text-zinc-400">
          Memuat riwayat transaksi...
        </div>
      ) : transactions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/50 p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300">
            <HistoryIcon className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-medium text-zinc-100">
            Tidak ada transaksi ditemukan
          </h2>
          <p className="mt-1 text-base text-zinc-400">
            Ubah filter di atas atau catat transaksi baru di tab Catat.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {transactions.map((tx) => {
            const sourceName = walletNameMap.get(tx.walletId) ?? 'Dompet'
            const destName = tx.destinationWalletId
              ? (walletNameMap.get(tx.destinationWalletId) ?? 'Dompet')
              : null
            const walletRoute =
              tx.type === 'transfer' && destName
                ? `${sourceName} -> ${destName}`
                : sourceName

            const lineItems = tx.items ?? []
            const hasItems = lineItems.length > 0
            const isExpanded = Boolean(expandedIds[tx.id])
            const itemsSum = hasItems
              ? lineItems.reduce((sum, item) => sum + item.price, 0)
              : 0

            return (
              <article
                key={tx.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3 sm:p-4"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950">
                      {renderTypeIcon(tx.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-base font-medium text-zinc-100">
                        {tx.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
                        <span className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-zinc-300">
                          {TRANSACTION_TYPE_LABELS[tx.type]}
                        </span>
                        <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-zinc-300">
                          {tx.category}
                        </span>
                        <span>{walletRoute}</span>
                        <span>·</span>
                        <span>{formatDateId(tx.date)}</span>
                      </div>
                      {tx.notes && (
                        <p className="mt-1.5 break-words text-sm text-zinc-400">
                          {tx.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-3 sm:shrink-0 sm:border-t-0 sm:pt-0">
                    <p className="text-base font-semibold text-amber-400 tabular-nums sm:text-right">
                      {renderNominalPrefix(tx.type)}
                      {formatRupiah(tx.amount)}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingTx(tx)}
                        aria-label={`Edit transaksi ${tx.title}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                      >
                        <PencilIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null)
                          setDeletingTx(tx)
                        }}
                        aria-label={`Hapus transaksi ${tx.title}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-400 transition hover:border-red-500/40 hover:text-red-300"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {hasItems && (
                  <div className="mt-3 border-t border-zinc-800/80 pt-3">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(tx.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                    >
                      <span>Rincian ({lineItems.length} item)</span>
                      <ChevronDownIcon
                        className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="mt-2.5 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
                        <ul className="divide-y divide-zinc-800/80">
                          {lineItems.map((line, lineIdx) => (
                            <li
                              key={`${tx.id}-line-${lineIdx}`}
                              className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <span className="break-words text-sm text-zinc-200">
                                  {line.name}
                                </span>
                                <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-400 tabular-nums">
                                  {line.qty}x
                                </span>
                              </div>
                              <span className="shrink-0 text-sm font-medium text-amber-400 tabular-nums">
                                {formatRupiah(line.price)}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {itemsSum !== tx.amount && (
                          <div className="mt-2 flex items-center justify-between border-t border-zinc-800 pt-2 text-xs text-zinc-400">
                            <span>Subtotal Rincian</span>
                            <span className="font-medium text-amber-400 tabular-nums">
                              {formatRupiah(itemsSum)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {editingTx && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-tx-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-zinc-800 bg-zinc-900 p-5 sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="edit-tx-modal-title"
                className="text-lg font-semibold text-zinc-100"
              >
                Edit Transaksi
              </h2>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                aria-label="Tutup modal edit"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <TransactionForm
              wallets={wallets}
              initialTransaction={editingTx}
              onSubmit={async (payload) => {
                await onUpdateTransaction(editingTx.id, payload)
                setEditingTx(null)
              }}
              onCancel={() => setEditingTx(null)}
            />
          </div>
        </div>
      )}

      {deletingTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-tx-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <h2
              id="delete-tx-modal-title"
              className="text-lg font-semibold text-zinc-100"
            >
              Hapus Transaksi?
            </h2>
            <p className="mt-2 text-base text-zinc-300">
              Transaksi <span className="font-medium text-zinc-100">{deletingTx.title}</span>{' '}
              sebesar{' '}
              <span className="font-semibold text-amber-400 tabular-nums">
                {formatRupiah(deletingTx.amount)}
              </span>{' '}
              akan dihapus permanen dan saldo dompet akan disesuaikan.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setDeletingTx(null)}
                disabled={deleting}
                className="min-h-[44px] flex-1 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-base font-medium text-zinc-200 transition hover:bg-zinc-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDeleteTx}
                disabled={deleting}
                className="min-h-[44px] flex-1 rounded-xl bg-red-600 px-4 py-2 text-base font-semibold text-white transition hover:bg-red-500 disabled:opacity-60"
              >
                {deleting ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
