import { useCallback, useEffect, useRef, useState } from 'react'
import { AiCaptureBar } from './components/AiCaptureBar'
import { AiReviewModal } from './components/AiReviewModal'
import { DashboardSection } from './components/DashboardSection'
import { HistorySection } from './components/HistorySection'
import {
  HistoryIcon,
  HomeIcon,
  LogOutIcon,
  PlusIcon,
  RefreshIcon,
  WalletIcon,
} from './components/Icons'
import { LockScreen } from './components/LockScreen'
import { TransactionForm } from './components/TransactionForm'
import { WalletSection } from './components/WalletSection'
import {
  ApiError,
  authLogout,
  authMe,
  createTransaction,
  createTransactionsBatch,
  createWallet,
  deleteTransaction,
  deleteWallet,
  getTransactions,
  getWallets,
  updateTransaction,
  updateWallet,
} from './lib/api'
import { getCurrentYearMonth } from './lib/format'
import type {
  ParsedMediaResponse,
  Transaction,
  TransactionFilters,
  TransactionPayload,
  Wallet,
  WalletPayload,
} from './types/finance'

type AuthState = 'checking' | 'unauthenticated' | 'authenticated'
type TabKey = 'dashboard' | 'wallets' | 'add' | 'history'

export function App() {
  const [authState, setAuthState] = useState<AuthState>('checking')
  const [authCheckError, setAuthCheckError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard')

  const [wallets, setWallets] = useState<Wallet[]>([])
  const [totalBalance, setTotalBalance] = useState(0)
  const [walletsLoading, setWalletsLoading] = useState(false)

  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [transactionsLoading, setTransactionsLoading] = useState(false)
  const [dashboardMonth, setDashboardMonth] = useState(() =>
    getCurrentYearMonth(),
  )
  const [dashboardTransactions, setDashboardTransactions] = useState<
    Transaction[]
  >([])
  const [dashboardLoading, setDashboardLoading] = useState(false)
  const [pendingAiResult, setPendingAiResult] =
    useState<ParsedMediaResponse | null>(null)

  const [filters, setFilters] = useState<TransactionFilters>(() => ({
    month: getCurrentYearMonth(),
    type: '',
    category: '',
    walletId: '',
  }))

  const [globalError, setGlobalError] = useState<string | null>(null)
  const [toast, setToast] = useState<{
    message: string
    showHistoryAction?: boolean
  } | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const txRequestIdRef = useRef(0)
  const dashRequestIdRef = useRef(0)

  const showToast = useCallback(
    (message: string, options?: { showHistoryAction?: boolean }) => {
      setToast({ message, showHistoryAction: options?.showHistoryAction })
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null)
      }, 4000)
    },
    [],
  )

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    authMe()
      .then((res) => {
        if (cancelled) return
        setAuthCheckError(null)
        if (res.authenticated) {
          setWalletsLoading(true)
          setTransactionsLoading(true)
          setDashboardLoading(true)
          setAuthState('authenticated')
        } else {
          setAuthState('unauthenticated')
        }
      })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof ApiError) {
          setAuthCheckError(err.message)
        } else {
          setAuthCheckError('Gagal memeriksa sesi ke server')
        }
        setAuthState('unauthenticated')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleApiError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 401) {
      setAuthState('unauthenticated')
      return
    }
    if (err instanceof ApiError) {
      setGlobalError(err.message)
    } else {
      setGlobalError(fallback)
    }
  }, [])

  const loadWallets = useCallback(async () => {
    setWalletsLoading(true)
    try {
      const res = await getWallets()
      setWallets(res.wallets)
      setTotalBalance(res.totalBalance)
      setGlobalError(null)
    } catch (err) {
      handleApiError(err, 'Gagal memuat daftar dompet')
    } finally {
      setWalletsLoading(false)
    }
  }, [handleApiError])

  const loadTransactions = useCallback(
    async (activeFilters: TransactionFilters) => {
      const reqId = ++txRequestIdRef.current
      setTransactionsLoading(true)
      try {
        const res = await getTransactions(activeFilters)
        if (reqId !== txRequestIdRef.current) return
        setTransactions(res.transactions)
        setGlobalError(null)
      } catch (err) {
        if (reqId !== txRequestIdRef.current) return
        handleApiError(err, 'Gagal memuat riwayat transaksi')
      } finally {
        if (reqId === txRequestIdRef.current) {
          setTransactionsLoading(false)
        }
      }
    },
    [handleApiError],
  )

  useEffect(() => {
    if (authState !== 'authenticated') return
    let cancelled = false
    getWallets()
      .then((res) => {
        if (cancelled) return
        setWallets(res.wallets)
        setTotalBalance(res.totalBalance)
        setGlobalError(null)
      })
      .catch((err) => {
        if (cancelled) return
        handleApiError(err, 'Gagal memuat daftar dompet')
      })
      .finally(() => {
        if (!cancelled) {
          setWalletsLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [authState, handleApiError])

  useEffect(() => {
    if (authState !== 'authenticated') return
    const reqId = ++txRequestIdRef.current
    getTransactions(filters)
      .then((res) => {
        if (reqId !== txRequestIdRef.current) return
        setTransactions(res.transactions)
        setGlobalError(null)
      })
      .catch((err) => {
        if (reqId !== txRequestIdRef.current) return
        handleApiError(err, 'Gagal memuat riwayat transaksi')
      })
      .finally(() => {
        if (reqId === txRequestIdRef.current) {
          setTransactionsLoading(false)
        }
      })
  }, [authState, filters, handleApiError])

  const loadDashboardTransactions = useCallback(
    async (month: string) => {
      const reqId = ++dashRequestIdRef.current
      setDashboardLoading(true)
      try {
        const res = await getTransactions({
          month,
          type: '',
          category: '',
          walletId: '',
        })
        if (reqId !== dashRequestIdRef.current) return
        setDashboardTransactions(res.transactions)
        setGlobalError(null)
      } catch (err) {
        if (reqId !== dashRequestIdRef.current) return
        handleApiError(err, 'Gagal memuat ringkasan dashboard')
      } finally {
        if (reqId === dashRequestIdRef.current) {
          setDashboardLoading(false)
        }
      }
    },
    [handleApiError],
  )

  useEffect(() => {
    if (authState !== 'authenticated') return
    const reqId = ++dashRequestIdRef.current
    getTransactions({
      month: dashboardMonth,
      type: '',
      category: '',
      walletId: '',
    })
      .then((res) => {
        if (reqId !== dashRequestIdRef.current) return
        setDashboardTransactions(res.transactions)
        setGlobalError(null)
      })
      .catch((err) => {
        if (reqId !== dashRequestIdRef.current) return
        handleApiError(err, 'Gagal memuat ringkasan dashboard')
      })
      .finally(() => {
        if (reqId === dashRequestIdRef.current) {
          setDashboardLoading(false)
        }
      })
  }, [authState, dashboardMonth, handleApiError])

  function handleChangeDashboardMonth(nextMonth: string) {
    setDashboardLoading(true)
    setDashboardMonth(nextMonth)
  }

  function handleChangeFilters(nextFilters: TransactionFilters) {
    setTransactionsLoading(true)
    setFilters(nextFilters)
  }

  async function refreshAll() {
    await Promise.all([
      loadWallets(),
      loadTransactions(filters),
      loadDashboardTransactions(dashboardMonth),
    ])
  }

  async function handleLogout() {
    try {
      await authLogout()
    } finally {
      setWallets([])
      setTransactions([])
      setDashboardTransactions([])
      setTotalBalance(0)
      setPendingAiResult(null)
      setAuthState('unauthenticated')
    }
  }

  async function handleCreateWallet(payload: WalletPayload) {
    await createWallet(payload)
    await loadWallets()
    showToast('Dompet berhasil ditambahkan')
  }

  async function handleUpdateWallet(id: string, payload: WalletPayload) {
    await updateWallet(id, payload)
    await loadWallets()
    showToast('Dompet berhasil diperbarui')
  }

  async function handleDeleteWallet(id: string) {
    await deleteWallet(id)
    await loadWallets()
    showToast('Dompet berhasil dihapus')
  }

  async function handleCreateTransaction(payload: TransactionPayload) {
    await createTransaction(payload)
    await refreshAll()
    showToast('Transaksi disimpan. Siap catat lagi!', {
      showHistoryAction: true,
    })
  }

  async function handleUpdateTransaction(
    id: string,
    payload: TransactionPayload,
  ) {
    await updateTransaction(id, payload)
    await refreshAll()
    showToast('Transaksi berhasil diperbarui')
  }

  async function handleDeleteTransaction(id: string) {
    await deleteTransaction(id)
    await refreshAll()
    showToast('Transaksi berhasil dihapus')
  }

  async function handleSaveAiBatch(payloads: TransactionPayload[]) {
    await createTransactionsBatch(payloads)
    setPendingAiResult(null)
    await refreshAll()
    showToast(`${payloads.length} transaksi AI berhasil disimpan`, {
      showHistoryAction: true,
    })
  }

  if (authState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-300">
        <p className="text-base">Memuat CatatKeuangan...</p>
      </div>
    )
  }

  if (authState === 'unauthenticated') {
    return (
      <div>
        {authCheckError && (
          <div className="bg-red-500/15 px-4 py-2 text-center text-sm text-red-300">
            {authCheckError}
          </div>
        )}
        <LockScreen
          onSuccess={() => {
            setAuthCheckError(null)
            setWalletsLoading(true)
            setTransactionsLoading(true)
            setDashboardLoading(true)
            setAuthState('authenticated')
          }}
        />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-3 py-2 sm:px-4 sm:py-3">
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold tracking-tight text-zinc-100 sm:text-lg">
              CatatKeuangan
            </span>
          </div>

          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-1 md:flex"
          >
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                activeTab === 'dashboard'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <HomeIcon className="h-4 w-4" />
              <span>Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('wallets')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                activeTab === 'wallets'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <WalletIcon className="h-4 w-4" />
              <span>Dompet</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('add')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                activeTab === 'add'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <PlusIcon className="h-4 w-4" />
              <span>Catat</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                activeTab === 'history'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              <HistoryIcon className="h-4 w-4" />
              <span>Riwayat</span>
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshAll()}
              aria-label="Muat ulang data"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
            >
              <RefreshIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
            >
              <LogOutIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 pt-3 pb-24 sm:px-4 sm:pt-5 md:pb-10">
        {toast && (
          <div
            role="status"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-sm font-medium text-amber-300 sm:mb-4 sm:px-4 sm:py-3"
          >
            <span>{toast.message}</span>
            {toast.showHistoryAction && activeTab !== 'history' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('history')
                  setToast(null)
                }}
                className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/30"
              >
                Lihat Riwayat
              </button>
            )}
          </div>
        )}

        {globalError && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300 sm:mb-4 sm:px-4 sm:py-3"
          >
            <span>{globalError}</span>
            <button
              type="button"
              onClick={() => setGlobalError(null)}
              className="shrink-0 font-medium underline"
            >
              Tutup
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardSection
            wallets={wallets}
            totalBalance={totalBalance}
            month={dashboardMonth}
            transactions={dashboardTransactions}
            loading={walletsLoading || dashboardLoading}
            onChangeMonth={handleChangeDashboardMonth}
            onParsedAi={(res) => setPendingAiResult(res)}
            onUnauthorized={() => setAuthState('unauthenticated')}
            onGoToWallets={() => setActiveTab('wallets')}
            onGoToHistory={() => setActiveTab('history')}
          />
        )}

        {activeTab === 'wallets' && (
          <WalletSection
            wallets={wallets}
            totalBalance={totalBalance}
            loading={walletsLoading}
            onCreateWallet={handleCreateWallet}
            onUpdateWallet={handleUpdateWallet}
            onDeleteWallet={handleDeleteWallet}
          />
        )}

        {activeTab === 'add' && (
          <div className="mx-auto max-w-2xl space-y-3 sm:space-y-4">
            <AiCaptureBar
              disabled={wallets.length === 0}
              onParsed={(res) => setPendingAiResult(res)}
              onNeedWallet={() => setActiveTab('wallets')}
              onUnauthorized={() => setAuthState('unauthenticated')}
            />
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3.5 sm:p-5">
              <h1 className="mb-3 text-base font-semibold text-zinc-100 sm:mb-4 sm:text-lg">
                Catat Transaksi Manual
              </h1>
              <TransactionForm
                wallets={wallets}
                onSubmit={handleCreateTransaction}
                onGoToWallets={() => setActiveTab('wallets')}
              />
            </section>
          </div>
        )}

        {activeTab === 'history' && (
          <HistorySection
            wallets={wallets}
            transactions={transactions}
            filters={filters}
            loading={transactionsLoading}
            onChangeFilters={handleChangeFilters}
            onUpdateTransaction={handleUpdateTransaction}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}
      </main>

      <nav
        aria-label="Navigasi mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-4">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium transition ${
              activeTab === 'dashboard' ? 'text-amber-400' : 'text-zinc-400'
            }`}
          >
            <HomeIcon className="h-5 w-5" />
            <span>Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wallets')}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium transition ${
              activeTab === 'wallets' ? 'text-amber-400' : 'text-zinc-400'
            }`}
          >
            <WalletIcon className="h-5 w-5" />
            <span>Dompet</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium transition ${
              activeTab === 'add' ? 'text-amber-400' : 'text-zinc-400'
            }`}
          >
            <PlusIcon className="h-5 w-5" />
            <span>Catat</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium transition ${
              activeTab === 'history' ? 'text-amber-400' : 'text-zinc-400'
            }`}
          >
            <HistoryIcon className="h-5 w-5" />
            <span>Riwayat</span>
          </button>
        </div>
      </nav>

      {pendingAiResult && (
        <AiReviewModal
          sourceType={pendingAiResult.source_type}
          initialItems={pendingAiResult.transactions}
          wallets={wallets}
          onSaveAll={handleSaveAiBatch}
          onClose={() => setPendingAiResult(null)}
        />
      )}
    </div>
  )
}

export default App
