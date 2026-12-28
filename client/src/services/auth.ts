import { api, apiOrigin, json, legacyFixtures } from './api'
import { clearSessionToken, saveSessionToken } from './session'
import { legacyAuth } from './legacyAuth'
import { restoreGoogleSession, signInWithGoogle, logoutGoogleSession } from './googleAuth'

export type MockUser = { id: string; name: string; email: string; imageUrl?: string | null }
export type Registration = { name: string; email: string; password: string }
export type Credentials = { email: string; password: string }
type UserResponse = { user: MockUser; sessionToken?: string }
async function signIn(path: string, body: unknown, remember: boolean) {
  const response = await api<UserResponse>(path, {
    ...json('POST', body),
    ...(apiOrigin ? { headers: { 'X-Session-Transport': 'bearer' } } : {}),
  }, false)
  if (apiOrigin) {
    if (!response.sessionToken) throw new Error('The server does not support this session configuration.')
    saveSessionToken(response.sessionToken, remember)
  }
  return response.user
}

export const authService = {
  async restore(): Promise<MockUser | null> {
    if (legacyFixtures) return await restoreGoogleSession() ?? legacyAuth.getSession()
    try { return (await api<UserResponse>('/api/auth/me', {}, false)).user }
    catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 401) { clearSessionToken(); return null }
      throw error
    }
  },
  async register(input: Registration) {
    if (legacyFixtures) return legacyAuth.register(input)
    return signIn('/api/auth/register', input, true)
  },
  async login(input: Credentials, remember: boolean) {
    if (legacyFixtures) return legacyAuth.login(input, remember)
    return signIn('/api/auth/login', { ...input, remember }, remember)
  },
  async loginWithGoogle(remember: boolean) {
    if (legacyFixtures) return legacyAuth.loginWithGoogle(remember)
    throw new Error('Configure Google sign-in to continue.')
  },
  async google(credential: string, remember: boolean) {
    if (legacyFixtures) return signInWithGoogle(credential)
    return signIn('/api/auth/google', { credential, remember }, remember)
  },
  async linkGoogle(credential: string, password: string) {
    return api('/api/auth/google/link', json('POST', { credential, password }), false)
  },
  async logout() {
    if (legacyFixtures) { logoutGoogleSession(); legacyAuth.logout(); return }
    await api('/api/auth/logout', json('POST'), false)
    clearSessionToken()
  },
}
