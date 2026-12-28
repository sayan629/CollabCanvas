import { create } from 'zustand'
import { authService, type MockUser } from '../services/auth'
import { clearSessionToken } from '../services/session'

export const useAuth = create<{
  user: MockUser | null; status: 'loading' | 'ready' | 'error'; error: string
  setUser: (user: MockUser | null) => void; restore: () => Promise<void>; logout: () => Promise<void>
}>((set) => ({
  user: null, status: 'loading', error: '',
  setUser: user => set({ user, status: 'ready', error: '' }),
  async restore() {
    set({ status: 'loading', error: '' })
    try { set({ user: await authService.restore(), status: 'ready' }) }
    catch { set({ user: null, status: 'error', error: 'Session could not be restored. Check the server connection and retry.' }) }
  },
  async logout() {
    await authService.logout()
    set({ user: null, status: 'ready' })
  },
}))
window.addEventListener('collabcanvas:session-expired', () => {
  clearSessionToken()
  useAuth.getState().setUser(null)
})
