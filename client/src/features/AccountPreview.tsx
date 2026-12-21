import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { Dashboard } from './boards/Dashboard'
import { Workspace } from '../canvas/Workspace'

export function AccountPreview() {
  const user = useAuth(s => s.user)
  return user ? <Dashboard /> : <Navigate to="/?auth=login" replace />
}

export function ProtectedBoardDetail() {
  const user = useAuth(s => s.user)
  const { id } = useParams()
  return user ? <Workspace key={id} /> : <Navigate to="/?auth=login" replace />
}

export function AuthEntry({ mode }: { mode: 'login' | 'register' }) {
  const user = useAuth(s => s.user)
  return <Navigate to={user ? '/dashboard' : `/?auth=${mode}`} replace />
}
