import { create } from 'zustand'
import { authService, type MockUser } from '../services/auth'

export const useAuth = create<{ user: MockUser | null; setUser: (user: MockUser | null) => void; logout: () => void }>((set) => ({
  user: authService.getSession(),
  setUser: (user) => set({ user }),
  logout: () => { authService.logout(); set({ user: null }) },
}))
