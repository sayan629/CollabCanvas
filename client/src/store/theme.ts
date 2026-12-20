import { create } from 'zustand'

export type Theme = 'light' | 'dark'
function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem('collabcanvas-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch { /* Storage may be unavailable. */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export const useTheme = create<{ theme: Theme; toggle: () => void }>((set) => ({
  theme: initialTheme(),
  toggle: () => set((state) => {
    const theme = state.theme === 'light' ? 'dark' : 'light'
    try { localStorage.setItem('collabcanvas-theme', theme) } catch { /* Keep session state. */ }
    return { theme }
  }),
}))
