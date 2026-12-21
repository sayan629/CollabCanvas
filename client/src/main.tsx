import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { App } from './app/App'
import { restoreGoogleSession } from './services/googleAuth'
import { useAuth } from './store/auth'
import './styles.css'

async function start() {
  const user = await restoreGoogleSession()
  if (user) useAuth.getState().setUser(user)
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <BrowserRouter><App /></BrowserRouter>
    </MotionConfig>
  </StrictMode>,
  )
}
void start()
