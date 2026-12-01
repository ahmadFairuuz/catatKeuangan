import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDateId, formatRupiah } from '../lib/format'
import {
  TRANSACTION_TYPE_LABELS,
  WALLET_TYPE_LABELS,
  type ParsedMediaResponse,
  type Transaction,
  type TransactionType,
  type Wallet,
} from '../types/finance'
import { AiCaptureBar } from './AiCaptureBar'
import { ArrowDownIcon, ArrowSwapIcon, ArrowUpIcon } from './Icons'

interface DashboardSectionProps {
  wallets: Wallet[]
  totalBalance: number
  month: string
  transactions: Transaction[]
  loading: boolean
  onChangeMonth: (nextMonth: string) => void
  onParsedAi: (res: ParsedMediaResponse) => void
  onUnauthorized: () => void
  onGoToWallets: () => void
  onGoToHistory: () => void
}

type ChartMode = 'donut' | 'bar'

interface CategoryChartDatum {
  category: string
  amount: number
  percentage: number
  color: string
}

const CHART_COLORS = [
  '#f59e0b',
  '#38bdf8',
  '#34d399',
  '#a78bfa',
  '#fb7185',
  '#fbbf24',
  '#94a3b8',
]

interface TooltipEntry {
  payload?: CategoryChartDatum
}

function CategoryTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: TooltipEntry[]
}) {
  if (!active || !payload || payload.length === 0) return null
  const item = payload[0]?.payload
  if (!item) return null

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 shadow-lg">
      <p className="text-xs font-medium text-zinc-200">{item.category}</p>
      <p className="mt-0.5 text-sm font-semibold text-amber-400 tabular-nums">
        {formatRupiah(item.amount)}
      </p>
      <p className="text-xs text-zinc-400 tabular-nums">
        {item.percentage.toFixed(1)}% dari pengeluaran
      </p>
    </div>
  )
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

export function DashboardSection({
  wallets,
  totalBalance,
  month,
  transactions,
  loading,
  onChangeMonth,
  onParsedAi,
  onUnauthorized,
  onGoToWallets,
  onGoToHistory,
}: DashboardSectionProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('donut')

  const walletNameMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w.name])),
    [wallets],
  )

  const summary = useMemo(() => {
    let totalIncome = 0
    let totalExpense = 0
    const expenseByCategory = new Map<string, number>()

    for (const tx of transactions) {
      if (tx.type === 'income') {
        totalIncome += tx.amount
      } else if (tx.type === 'expense') {
        totalExpense += tx.amount
        expenseByCategory.set(
          tx.category,
          (expenseByCategory.get(tx.category) ?? 0) + tx.amount,
        )
      }
    }

    const categories: CategoryChartDatum[] = Array.from(
      expenseByCategory.entries(),
    )
      .sort((a, b) => b[1] - a[1])
      .map(([category, amount], idx) => ({
        category,
        amount,
        percentage: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }))

    return {
      totalIncome,
      totalExpense,
      netCashflow: totalIncome - totalExpense,
      categories,
    }
  }, [transactions])

  const recentTransactions = useMemo(
    () => transactions.slice(0, 5),
    [transactions],
  )

  return (
    <div className="space-y-3 sm:space-y-4">
      <AiCaptureBar
        disabled={wallets.length === 0}
        onParsed={onParsedAi}
        onNeedWallet={onGoToWallets}
        onUnauthorized={onUnauthorized}
      />

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3.5 sm:p-5">
        <div className="mb-3 flex flex-col gap-2.5 sm:mb-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div>
            <h1 className="text-base font-semibold text-zinc-100 sm:text-lg">
              Ringkasan Keuangan
            </h1>
            <p className="text-xs text-zinc-400 sm:text-sm">
              Periode bulan berjalan dan saldo seluruh dompet
            </p>
          </div>
          <input
            type="month"
            aria-label="Pilih bulan dashboard"
            value={month}
            onChange={(e) => {
              if (e.target.value) onChangeMonth(e.target.value)
            }}
            className="min-h-[42px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-amber-400 focus:outline-none sm:min-h-[44px] sm:w-48"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3">
          <div className="col-span-2 rounded-2xl border border-zinc-800 bg-zinc-950 p-3 sm:p-4 md:col-span-1">
            <p className="text-xs text-zinc-400 sm:text-sm">Total Saldo Keseluruhan</p>
            <p className="mt-0.5 text-xl font-semibold text-amber-400 tabular-nums sm:mt-1 sm:text-2xl">
              {loading ? '...' : formatRupiah(totalBalance)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 sm:mt-1">
              {wallets.length} dompet terdaftar
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-950 p-3 sm:p-4">
            <p className="text-xs text-zinc-400 sm:text-sm">Pemasukan</p>
            <p className="mt-0.5 truncate text-base font-semibold text-amber-400 tabular-nums sm:mt-1 sm:text-2xl">
              {loading ? '...' : formatRupiah(summary.totalIncome)}
            </p>
            <p className="mt-0.5 hidden text-xs text-zinc-500 sm:mt-1 sm:block">
              Tidak termasuk transfer
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-950 p-3 sm:p-4">
            <p className="text-xs text-zinc-400 sm:text-sm">Pengeluaran</p>
            <p className="mt-0.5 truncate text-base font-semibold text-amber-400 tabular-nums sm:mt-1 sm:text-2xl">
              {loading ? '...' : formatRupiah(summary.totalExpense)}
            </p>
            <p className="mt-0.5 truncate text-xs text-zinc-500 tabular-nums sm:mt-1">
              Selisih: {formatRupiah(summary.netCashflow)}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3.5 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-100 sm:text-base">
            Rincian Saldo per Dompet
          </h2>
          <button
            type="button"
            onClick={onGoToWallets}
            className="min-h-[38px] rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 sm:min-h-[40px] sm:text-sm"
          >
            Kelola Dompet
          </button>
        </div>

        {wallets.length === 0 ? (
          <p className="text-sm text-zinc-400">
            Belum ada dompet. Buat dompet terlebih dahulu di tab Dompet.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3">
            {wallets.map((w) => (
              <div
                key={w.id}
                className="flex min-w-0 flex-col items-start justify-between gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-3 sm:flex-row sm:items-center sm:gap-3 sm:px-3.5 sm:py-3"
              >
                <div className="min-w-0 max-w-full">
                  <p className="truncate text-sm font-medium text-zinc-100">
                    {w.name}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {WALLET_TYPE_LABELS[w.type]}
                  </p>
                </div>
                <p className="max-w-full truncate text-sm font-semibold text-amber-400 tabular-nums sm:shrink-0 sm:text-base">
                  {formatRupiah(w.currentBalance)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3.5 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Pengeluaran per Kategori
            </h2>
            <p className="text-xs text-zinc-400">
              Persentase pengeluaran bulan terpilih
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => setChartMode('donut')}
              className={`min-h-[36px] rounded-lg px-3 py-1 text-sm font-medium transition ${
                chartMode === 'donut'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              Donat
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              className={`min-h-[36px] rounded-lg px-3 py-1 text-sm font-medium transition ${
                chartMode === 'bar'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:text-zinc-100'
              }`}
            >
              Batang
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-zinc-400">
            Memuat grafik pengeluaran...
          </div>
        ) : summary.categories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/60 p-6 text-center text-sm text-zinc-400">
            Belum ada pengeluaran pada bulan ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-2">
            <div className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height={240}>
                {chartMode === 'donut' ? (
                  <PieChart>
                    <Pie
                      data={summary.categories}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {summary.categories.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CategoryTooltip />} />
                  </PieChart>
                ) : (
                  <BarChart
                    data={summary.categories}
                    margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
                  >
                    <XAxis
                      dataKey="category"
                      tick={{ fill: '#a1a1aa', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      tickFormatter={(val: string) =>
                        val.length > 9 ? `${val.slice(0, 8)}.` : val
                      }
                    />
                    <YAxis
                      tick={{ fill: '#a1a1aa', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                      tickFormatter={(val: number) =>
                        val >= 1_000_000
                          ? `${(val / 1_000_000).toFixed(1)}jt`
                          : val >= 1000
                            ? `${Math.round(val / 1000)}rb`
                            : String(val)
                      }
                    />
                    <Tooltip content={<CategoryTooltip />} />
                    <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                      {summary.categories.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            <ul className="space-y-2">
              {summary.categories.map((item) => (
                <li
                  key={item.category}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate text-sm text-zinc-200">
                      {item.category}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-xs text-zinc-400 tabular-nums">
                      {item.percentage.toFixed(1)}%
                    </span>
                    <span className="text-sm font-semibold text-amber-400 tabular-nums">
                      {formatRupiah(item.amount)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3.5 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-zinc-100">
            Transaksi Terbaru
          </h2>
          <button
            type="button"
            onClick={onGoToHistory}
            className="min-h-[40px] rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-600"
          >
            Lihat Semua
          </button>
        </div>

        {loading ? (
          <p className="py-4 text-center text-sm text-zinc-400">
            Memuat transaksi terbaru...
          </p>
        ) : recentTransactions.length === 0 ? (
          <p className="py-4 text-center text-sm text-zinc-400">
            Belum ada transaksi pada bulan ini.
          </p>
        ) : (
          <div className="space-y-2">
            {recentTransactions.map((tx) => {
              const sourceName = walletNameMap.get(tx.walletId) ?? 'Dompet'
              const destName = tx.destinationWalletId
                ? (walletNameMap.get(tx.destinationWalletId) ?? 'Dompet')
                : null
              const walletRoute =
                tx.type === 'transfer' && destName
                  ? `${sourceName} -> ${destName}`
                  : sourceName

              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900">
                      {renderTypeIcon(tx.type)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {tx.title}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {TRANSACTION_TYPE_LABELS[tx.type]} · {tx.category} ·{' '}
                        {walletRoute} · {formatDateId(tx.date)}
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-amber-400 tabular-nums">
                    {renderNominalPrefix(tx.type)}
                    {formatRupiah(tx.amount)}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
