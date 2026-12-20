import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, LogOut } from 'lucide-react'
import { useAuth } from '../store/auth'
import { ThemeToggle } from '../components/ui'
import { Brand } from './Landing'

export function AccountPreview() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  if (!user) return <Navigate to="/?auth=login" replace />
  return <div className="landing account-preview">
    <header className="landing-nav"><button className="text-link" onClick={() => navigate('/')} aria-label="Back to home"><Brand /></button>
      <div className="nav-actions"><ThemeToggle/><button className="landing-cta small" onClick={() => { logout(); navigate('/', { replace: true }) }}><LogOut size={16}/> Log out</button></div>
    </header>
    <main className="account-content"><div className="landing-kicker">COLLABCANVAS / LOCAL PREVIEW</div>
      <h1>Welcome, {user.name}.</h1><p>You are signed in to the local preview. Your workspace will be available in a later phase.</p>
      <button className="explore-link" onClick={() => navigate('/')}><ArrowLeft size={16}/> Back to landing</button>
    </main>
  </div>
}

export function AuthEntry({ mode }: { mode: 'login' | 'register' }) {
  const user = useAuth(s => s.user)
  return <Navigate to={user ? '/dashboard' : `/?auth=${mode}`} replace />
}
