import { getMonthRange } from './format'
import type {
  ParsedMediaResponse,
  Transaction,
  TransactionFilters,
  TransactionPayload,
  Wallet,
  WalletPayload,
} from '../types/finance'

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (
    init?.body !== undefined &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers,
  })

  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text) as unknown
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    const errorMessage =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Terjadi kesalahan (${res.status})`
    throw new ApiError(errorMessage, res.status)
  }

  return data as T
}

export function authMe(): Promise<{ authenticated: boolean }> {
  return request('/api/v1/auth/me')
}

export function authLogin(passcode: string): Promise<{ authenticated: boolean }> {
  return request('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  })
}

export function authLogout(): Promise<{ authenticated: boolean }> {
  return request('/api/v1/auth/logout', {
    method: 'POST',
  })
}

export function getWallets(): Promise<{ wallets: Wallet[]; totalBalance: number }> {
  return request('/api/v1/wallets')
}

export function createWallet(payload: WalletPayload): Promise<{ wallet: Wallet }> {
  return request('/api/v1/wallets', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateWallet(
  id: string,
  payload: Partial<WalletPayload>,
): Promise<{ wallet: Omit<Wallet, 'currentBalance'> }> {
  return request(`/api/v1/wallets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteWallet(id: string): Promise<{ deleted: boolean; id: string }> {
  return request(`/api/v1/wallets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export function getTransactions(
  filters?: TransactionFilters,
): Promise<{ transactions: Transaction[] }> {
  const params = new URLSearchParams()
  if (filters) {
    if (filters.type) params.set('type', filters.type)
    if (filters.category) params.set('category', filters.category)
    if (filters.walletId) params.set('walletId', filters.walletId)
    if (filters.month) {
      const range = getMonthRange(filters.month)
      if (range) {
        params.set('dateFrom', range.dateFrom)
        params.set('dateTo', range.dateTo)
      }
    }
  }
  const query = params.toString()
  return request(`/api/v1/transactions${query ? `?${query}` : ''}`)
}

export function createTransaction(
  payload: TransactionPayload,
): Promise<{ transaction: Transaction; transactions: Transaction[] }> {
  return request('/api/v1/transactions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateTransaction(
  id: string,
  payload: Partial<TransactionPayload>,
): Promise<{ transaction: Transaction }> {
  return request(`/api/v1/transactions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteTransaction(
  id: string,
): Promise<{ deleted: boolean; id: string }> {
  return request(`/api/v1/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export function createTransactionsBatch(
  payloads: TransactionPayload[],
): Promise<{ transactions: Transaction[] }> {
  return request('/api/v1/transactions', {
    method: 'POST',
    body: JSON.stringify({ transactions: payloads }),
  })
}

export function parseMediaTransactions(
  file: File,
  todayIsoDate: string,
): Promise<ParsedMediaResponse> {
  const formData = new FormData()
  formData.append('media', file, file.name)
  formData.append('today', todayIsoDate)

  return request('/api/v1/transactions/parse-media', {
    method: 'POST',
    body: formData,
  })
}
