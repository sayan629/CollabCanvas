import { Navigate, useParams, useNavigate } from 'react-router-dom'
import { lazy, Suspense, useEffect, useState } from 'react'
import { api, json } from '../services/api'
import { useAuth } from '../store/auth'
import { Dashboard } from './boards/Dashboard'
const Workspace = lazy(() => import('../canvas/Workspace').then(module => ({ default: module.Workspace })))

export function AccountPreview() {
  const user = useAuth(s => s.user)
  const status = useAuth(s => s.status)
  const restore = useAuth(s => s.restore)
  const error = useAuth(s => s.error)
  if (status === 'loading') return <p role="status">Restoring session…</p>
  if (status === 'error') return <p role="alert">{error} <button onClick={() => void restore()}>Retry</button></p>
  return user ? <Dashboard /> : <Navigate to="/?auth=login" replace />
}

export function ProtectedBoardDetail() {
  const user = useAuth(s => s.user)
  const status = useAuth(s => s.status)
  const restore = useAuth(s => s.restore)
  const error = useAuth(s => s.error)
  const { id } = useParams()
  if (status === 'loading') return <p role="status">Restoring session…</p>
  if (status === 'error') return <p role="alert">{error} <button onClick={() => void restore()}>Retry</button></p>
  return user ? <Suspense fallback={<p role="status">Loading workspace…</p>}><Workspace key={id}/></Suspense> : <Navigate to="/?auth=login" replace />
}

export function AuthEntry({ mode }: { mode: 'login' | 'register' }) {
  const user = useAuth(s => s.user)
  return <Navigate to={user ? '/dashboard' : `/?auth=${mode}`} replace />
}

export function JoinBoard() {
  const { token = '' } = useParams()
  const { user, status } = useAuth()
  const navigate = useNavigate()
  const [info, setInfo] = useState<{ title: string; role: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!user) return
    let active = true
    void api<{ invitation: { title: string; role: string } }>('/api/v1/invitations/' + encodeURIComponent(token))
      .then(r => { if (active) setInfo(r.invitation) }).catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [user, token])
  if (status === 'loading') return <p role="status">Restoring session…</p>
  if (!user) return <Navigate to={'/?auth=login&returnTo=' + encodeURIComponent('/join/' + token)} replace/>
  async function accept() {
    if (busy) return
    setBusy(true)
    try {
      const result = await api<{ board: { id: string } }>('/api/v1/invitations/' + encodeURIComponent(token) + '/accept', json('POST', {}))
      navigate('/boards/' + result.board.id, { replace: true })
    } catch (e) { setError(e instanceof Error ? e.message : 'Invitation failed.') }
    finally { setBusy(false) }
  }
  return <main className="workspace-missing"><h1>Board invitation</h1>
    {error ? <p role="alert">{error}</p> : info ? <><p>Join {info.title} as {info.role}.</p><button disabled={busy} onClick={() => void accept()}>Accept invitation</button></> : <p role="status">Loading invitation…</p>}
    <button onClick={() => navigate('/dashboard')}>Back to workspace</button></main>
}
