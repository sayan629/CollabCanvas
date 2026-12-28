import { bearerHeaders, clearSessionToken } from './session'
export const legacyFixtures = import.meta.env.MODE === 'test' && import.meta.env.VITE_LEGACY_FIXTURES === '1'
export const apiOrigin = (import.meta.env.VITE_API_ORIGIN as string | undefined)?.replace(/\/$/, '') ?? ''

export class ApiFailure extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}
export async function api<T>(path: string, options: RequestInit = {}, notify = true): Promise<T> {
  let response: Response
  try {
    response = await fetch(apiOrigin + path, {
      ...options, credentials: apiOrigin ? 'omit' : 'include',
      headers: { ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(apiOrigin ? bearerHeaders() : {}), ...options.headers },
    })
  } catch { throw new ApiFailure(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection and retry.') }
  const data = await response.json().catch(() => null) as { error?: { code?: string; message?: string } } | null
  if (!response.ok) {
    if (response.status === 401 && notify) {
      clearSessionToken()
      window.dispatchEvent(new Event('collabcanvas:session-expired'))
    }
    throw new ApiFailure(response.status, data?.error?.code ?? 'REQUEST_FAILED', data?.error?.message ?? 'Request failed.')
  }
  return data as T
}
export const json = (method: string, body?: unknown): RequestInit => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
