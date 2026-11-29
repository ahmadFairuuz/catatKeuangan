import { useState, type FormEvent } from 'react'
import { ApiError } from '../lib/api'
import { formatRupiah } from '../lib/format'
import {
  WALLET_TYPES,
  WALLET_TYPE_LABELS,
  type Wallet,
  type WalletPayload,
  type WalletType,
} from '../types/finance'
import { PencilIcon, PlusIcon, TrashIcon, WalletIcon, XIcon } from './Icons'

interface WalletSectionProps {
  wallets: Wallet[]
  totalBalance: number
  loading: boolean
  onCreateWallet: (payload: WalletPayload) => Promise<void>
  onUpdateWallet: (id: string, payload: WalletPayload) => Promise<void>
  onDeleteWallet: (id: string) => Promise<void>
}

export function WalletSection({
  wallets,
  totalBalance,
  loading,
  onCreateWallet,
  onUpdateWallet,
  onDeleteWallet,
}: WalletSectionProps) {
  const [modalOpen, setModalOpen] = useState(false)
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null)
  const [name, setName] = useState('')
  const [type, setType] = useState<WalletType>('bank')
  const [balanceRaw, setBalanceRaw] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  function openCreateModal() {
    setEditingWallet(null)
    setName('')
    setType('bank')
    setBalanceRaw('0')
    setFormError(null)
    setConfirmDelete(false)
    setModalOpen(true)
  }

  function openEditModal(wallet: Wallet) {
    setEditingWallet(wallet)
    setName(wallet.name)
    setType(wallet.type)
    setBalanceRaw(String(wallet.initialBalance))
    setFormError(null)
    setConfirmDelete(false)
    setModalOpen(true)
  }

  function closeModal() {
    if (submitting) return
    setModalOpen(false)
    setEditingWallet(null)
    setConfirmDelete(false)
    setFormError(null)
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setFormError('Nama dompet wajib diisi')
      return
    }
    const parsedBalance = balanceRaw === '' ? 0 : Number(balanceRaw)
    if (!Number.isSafeInteger(parsedBalance) || parsedBalance < 0) {
      setFormError('Saldo awal harus bilangan bulat >= 0')
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const payload: WalletPayload = {
        name: trimmedName,
        type,
        initialBalance: parsedBalance,
      }
      if (editingWallet) {
        await onUpdateWallet(editingWallet.id, payload)
      } else {
        await onCreateWallet(payload)
      }
      setModalOpen(false)
      setEditingWallet(null)
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message)
      } else {
        setFormError('Gagal menyimpan dompet')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    if (!editingWallet) return
    setSubmitting(true)
    setFormError(null)
    try {
      await onDeleteWallet(editingWallet.id)
      setModalOpen(false)
      setEditingWallet(null)
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message)
      } else {
        setFormError('Gagal menghapus dompet')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const previewBalance = Number(balanceRaw || '0')

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-zinc-400">
              Total Saldo Keseluruhan
            </p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-amber-400 tabular-nums sm:text-3xl">
              {loading ? '...' : formatRupiah(totalBalance)}
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              {wallets.length} dompet aktif
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-base font-semibold text-zinc-950 transition hover:bg-amber-400 active:bg-amber-600"
          >
            <PlusIcon className="h-5 w-5" />
            <span>Tambah Dompet</span>
          </button>
        </div>
      </div>

      {!loading && wallets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/50 p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300">
            <WalletIcon className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-medium text-zinc-100">Belum ada dompet</h2>
          <p className="mt-1 text-base text-zinc-400">
            Tambahkan dompet seperti Tunai, Bank, atau E-Wallet untuk mulai mencatat transaksi.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-base font-medium text-zinc-100 transition hover:bg-zinc-700"
          >
            <PlusIcon className="h-5 w-5" />
            <span>Buat Dompet Pertama</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {wallets.map((wallet) => (
            <article
              key={wallet.id}
              className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-block rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                    {WALLET_TYPE_LABELS[wallet.type]}
                  </span>
                  <h3 className="mt-2 truncate text-lg font-semibold text-zinc-100">
                    {wallet.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal(wallet)}
                  aria-label={`Edit dompet ${wallet.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                >
                  <PencilIcon className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 border-t border-zinc-800/80 pt-3">
                <p className="text-xs text-zinc-400">Saldo Saat Ini</p>
                <p className="mt-0.5 text-xl font-semibold text-amber-400 tabular-nums">
                  {formatRupiah(wallet.currentBalance)}
                </p>
                <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                  Saldo awal: {formatRupiah(wallet.initialBalance)}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-zinc-800 bg-zinc-900 p-5 sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="wallet-modal-title"
                className="text-lg font-semibold text-zinc-100"
              >
                {editingWallet ? 'Edit Dompet' : 'Tambah Dompet'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="wallet-name"
                  className="mb-1.5 block text-sm font-medium text-zinc-300"
                >
                  Nama Dompet
                </label>
                <input
                  id="wallet-name"
                  type="text"
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: BCA, Tunai, GoPay"
                  disabled={submitting}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-base text-zinc-100 placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-sm font-medium text-zinc-300">
                  Tipe Dompet
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {WALLET_TYPES.map((wType) => {
                    const active = type === wType
                    return (
                      <button
                        key={wType}
                        type="button"
                        onClick={() => setType(wType)}
                        disabled={submitting}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-base font-medium transition ${
                          active
                            ? 'border-amber-500 bg-amber-500/15 text-amber-400'
                            : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        {WALLET_TYPE_LABELS[wType]}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="wallet-balance"
                  className="mb-1.5 block text-sm font-medium text-zinc-300"
                >
                  Saldo Awal (Rp)
                </label>
                <input
                  id="wallet-balance"
                  type="text"
                  inputMode="numeric"
                  value={balanceRaw}
                  onChange={(e) => setBalanceRaw(e.target.value.replace(/\D/g, ''))}
                  placeholder="0"
                  disabled={submitting}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-base text-zinc-100 tabular-nums placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
                />
                <p className="mt-1 text-sm text-amber-400 tabular-nums">
                  {formatRupiah(Number.isFinite(previewBalance) ? previewBalance : 0)}
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
                >
                  {formError}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-base font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-base font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Dompet'}
                </button>
              </div>

              {editingWallet && (
                <div className="border-t border-zinc-800 pt-4">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      disabled={submitting}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-base font-medium text-red-300 transition hover:bg-red-500/20"
                    >
                      <TrashIcon className="h-4 w-4" />
                      <span>Hapus Dompet</span>
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3">
                      <p className="text-sm text-red-200">
                        Yakin hapus dompet ini? Dompet hanya bisa dihapus jika belum memiliki transaksi.
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          disabled={submitting}
                          className="min-h-[44px] flex-1 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm font-medium text-zinc-200"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={submitting}
                          className="min-h-[44px] flex-1 rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                        >
                          {submitting ? 'Menghapus...' : 'Ya, Hapus'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
