import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { App } from './app/App'
import { useAuth } from './store/auth'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user"><BrowserRouter><App /></BrowserRouter></MotionConfig>
  </StrictMode>,
)
void useAuth.getState().restore()
