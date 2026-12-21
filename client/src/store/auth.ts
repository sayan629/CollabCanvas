import { create } from 'zustand'
import { authService, type MockUser } from '../services/auth'
import { logoutGoogleSession } from '../services/googleAuth'

export const useAuth = create<{ user: MockUser | null; setUser: (user: MockUser | null) => void; logout: () => void }>((set) => ({
  user: authService.getSession(),
  setUser: (user) => set({ user }),
  logout: () => { logoutGoogleSession(); authService.logout(); set({ user: null }) },
}))
