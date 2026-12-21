import { api, json, legacyFixtures } from './api'
import { legacyAuth } from './legacyAuth'
import { restoreGoogleSession, signInWithGoogle, logoutGoogleSession } from './googleAuth'

export type MockUser = { id: string; name: string; email: string; imageUrl?: string | null }
export type Registration = { name: string; email: string; password: string }
export type Credentials = { email: string; password: string }
type UserResponse = { user: MockUser }

export const authService = {
  async restore(): Promise<MockUser | null> {
    if (legacyFixtures) return await restoreGoogleSession() ?? legacyAuth.getSession()
    try { return (await api<UserResponse>('/api/auth/me', {}, false)).user }
    catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 401) return null
      throw error
    }
  },
  async register(input: Registration) {
    if (legacyFixtures) return legacyAuth.register(input)
    return (await api<UserResponse>('/api/auth/register', json('POST', input), false)).user
  },
  async login(input: Credentials, remember: boolean) {
    if (legacyFixtures) return legacyAuth.login(input, remember)
    return (await api<UserResponse>('/api/auth/login', json('POST', { ...input, remember }), false)).user
  },
  async loginWithGoogle(remember: boolean) {
    if (legacyFixtures) return legacyAuth.loginWithGoogle(remember)
    throw new Error('Configure Google sign-in to continue.')
  },
  async google(credential: string, remember: boolean) {
    if (legacyFixtures) return signInWithGoogle(credential)
    return (await api<UserResponse>('/api/auth/google', json('POST', { credential, remember }), false)).user
  },
  async linkGoogle(credential: string, password: string) {
    return api('/api/auth/google/link', json('POST', { credential, password }), false)
  },
  async logout() {
    if (legacyFixtures) { logoutGoogleSession(); legacyAuth.logout(); return }
    await api('/api/auth/logout', json('POST'), false)
  },
}
