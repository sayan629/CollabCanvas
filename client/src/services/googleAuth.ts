import type { MockUser } from './auth'

const sessionMarker = 'collabcanvas-google-session'
export const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

async function api(path: string, options?: RequestInit) {
  return fetch('/api/auth/' + path, { credentials: 'include', ...options })
}

export async function signInWithGoogle(credential: string): Promise<MockUser> {
  const response = await api('google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error?.message ?? 'Google sign-in failed.')
  localStorage.setItem(sessionMarker, '1')
  return data.user as MockUser
}

export async function restoreGoogleSession(): Promise<MockUser | null> {
  if (!localStorage.getItem(sessionMarker)) return null
  try {
    const response = await api('me')
    if (response.ok) return (await response.json()).user as MockUser
  } catch { /* The backend may be unavailable. */ }
  localStorage.removeItem(sessionMarker)
  return null
}

export function logoutGoogleSession() {
  if (!localStorage.getItem(sessionMarker)) return
  localStorage.removeItem(sessionMarker)
  void api('logout', { method: 'POST', keepalive: true }).catch(() => {})
}

type GoogleIdentity = {
  initialize: (options: { client_id: string; callback: (response: { credential?: string }) => void }) => void
  renderButton: (element: HTMLElement, options: { theme: string; size: string; width: number; text: string }) => void
  disableAutoSelect: () => void
}
declare global {
  interface Window { google?: { accounts: { id: GoogleIdentity } } }
}

let scriptPromise: Promise<GoogleIdentity> | undefined
export function loadGoogleIdentity(): Promise<GoogleIdentity> {
  if (window.google?.accounts.id) return Promise.resolve(window.google.accounts.id)
  if (!scriptPromise) {
    scriptPromise = new Promise<GoogleIdentity>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.onload = () => window.google?.accounts.id
        ? resolve(window.google.accounts.id)
        : reject(new Error('Google sign-in could not be loaded.'))
      script.onerror = () => { script.remove(); reject(new Error('Google sign-in could not be loaded. Check your connection.')) }
      document.head.appendChild(script)
    }).catch(error => { scriptPromise = undefined; throw error })
  }
  return scriptPromise
}
