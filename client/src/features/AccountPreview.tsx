import { Navigate, useParams, useNavigate } from 'react-router-dom'
import { lazy, Suspense, useEffect, useState } from 'react'
import { api, json } from '../services/api'
import { useAuth } from '../store/auth'
import { Dashboard } from './boards/Dashboard'
import './invitation.css'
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
  const [info, setInfo] = useState<{ title: string; role: string; boardId?: string; currentRole?: string | null } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!user) return
    let active = true
    void api<{ invitation: { title: string; role: string; boardId?: string; currentRole?: string | null } }>('/api/v1/invitations/' + encodeURIComponent(token))
      .then(r => { if (active) setInfo(r.invitation) }).catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [user, token, attempt])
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
  return <main className="invitation-page"><section className="invitation-card" aria-labelledby="invitation-title">
    <span className="invitation-kicker">COLLABCANVAS · BOARD ACCESS</span>
    <h1 id="invitation-title">Board invitation</h1>
    <p className="invitation-account">Signed in as {user.email}</p>
    {error ? <><p role="alert">{error}</p><button className="invitation-primary" onClick={() => {
      setError(''); setInfo(null); setAttempt(a => a + 1)
    }}>Refresh invitation</button></> : info ? <>
      <h2>{info.title}</h2>
      <p>{info.currentRole ? 'You already have access as ' + info.currentRole + '.' : 'You have been invited to join as ' + info.role + '.'}</p>
      <p>Open the board to collaborate live with everyone who is inside it.</p>
      {info.currentRole && info.boardId
        ? <button className="invitation-primary" onClick={() => navigate('/boards/' + info.boardId, { replace: true })}>Open board</button>
        : <button className="invitation-primary" disabled={busy} onClick={() => void accept()}>{busy ? 'Joining…' : 'Accept invitation'}</button>}
    </> : <p role="status">Loading invitation…</p>}
    <button className="invitation-back" onClick={() => navigate('/dashboard')}>Back to workspace</button>
  </section></main>
}
