import { useEffect, useState, useSyncExternalStore } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { LogOut, Share2, X } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { api, json } from '../services/api'
import { boardRepository, boardApiPath } from '../features/boards/repository'
import type { Board } from '../features/boards/types'
import { useAuth } from '../store/auth'
import type { BoardConnection } from './boardConnection'
import type { Viewport } from './model'

export function EndCanvasSession({ connection }: { connection: BoardConnection }) {
  const status = useSyncExternalStore(connection.subscribe, connection.snapshot)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [seconds, setSeconds] = useState(30)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null)
  useEffect(() => {
    if (!deadline || !dialog) return
    dialog.showModal()
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setSeconds(remaining)
      if (!remaining) setDeadline(null)
    }, 250)
    return () => { window.clearInterval(timer); if (dialog.open) dialog.close() }
  }, [deadline, dialog])
  return <>
    <button aria-label="End canvas session" title="End canvas session" disabled={status !== 'connected'}
      onClick={() => { setError(''); setSeconds(30); setDeadline(Date.now() + 30000) }}><LogOut size={18}/></button>
    {deadline && <dialog ref={setDialog} className="collaboration-dialog" aria-label="End canvas session"
      onCancel={event => { event.preventDefault(); setDeadline(null) }}>
      <div className="collab-dialog-title"><div><small>CANVAS SESSION</small><h2>End this session?</h2></div></div>
      <p>Everyone currently on this canvas will return to their workspace. The board and its contents will be kept.</p>
      <p>Confirmation expires in {seconds} seconds.</p>
      {error && <p role="alert">{error}</p>}
      <button autoFocus onClick={() => setDeadline(null)}>Cancel</button>{' '}
      <button onClick={() => {
        if (Date.now() >= deadline) { setDeadline(null); return }
        void connection.terminate().catch(() => setError('Could not end the session. Try again.'))
      }}>End session</button>
    </dialog>}
  </>
}

export function LiveStatus({ connection }: { connection: BoardConnection }) {
  const state = useSyncExternalStore(connection.subscribe, connection.snapshot)
  if (state === 'conflict') return <span>Pending changes need review. {connection.canApplyRecovery() && <button onClick={() => connection.resolve(false)}>Apply my changes</button>} <button onClick={() => connection.resolve(true)}>Discard pending</button></span>
  return <span>{({ connecting: 'Connecting…', connected: 'Connected', saving: 'Saving…', offline: 'Offline · reconnecting', revoked: 'Access revoked' })[state]}</span>
}
export function LiveCursors({ connection, view }: { connection: BoardConnection; view: Viewport }) {
  const people = useSyncExternalStore(connection.subscribe, connection.people)
  const reduced = useReducedMotion()
  return <div className="mock-cursors" aria-hidden="true">{people.filter(p => !p.local && p.presence === 'online').map(p =>
    <motion.div key={p.id} className="mock-cursor" animate={{ x: p.x * view.zoom + view.x, y: p.y * view.zoom + view.y }}
      transition={{ duration: reduced ? 0 : .12 }} style={{ color: p.color }}>
      <span className="mock-pointer">◆</span><span className="mock-cursor-name" style={{ background: p.color }}>{p.name}</span>
    </motion.div>)}</div>
}
export function LiveCollaborationControls({ connection, board }: { connection: BoardConnection; board: Board }) {
  const routeLocation = useLocation()
  const people = useSyncExternalStore(connection.subscribe, connection.people)
  const user = useAuth(s => s.user)!
  const [open, setOpen] = useState(() => Boolean((routeLocation.state as { showJoinCode?: boolean } | null)?.showJoinCode) && board.role === 'owner')
  const [current, setCurrent] = useState(board)
  const [role, setRole] = useState<'editor' | 'viewer'>('editor')
  const [link, setLink] = useState('')
  const [feedback, setFeedback] = useState('')
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null)
  const [busy, setBusy] = useState(false)
  const [joinCode, setJoinCode] = useState<{ code: string; expiresAt: string } | null>(null)
  useEffect(() => {
    if (!open || board.role !== 'owner') return
    let active = true
    void api<{ code: string; expiresAt: string }>(boardApiPath(board.id) + '/join-code', json('POST', {}))
      .then(result => { if (active) setJoinCode(result) })
      .catch(e => { if (active) setFeedback(e instanceof Error ? e.message : 'Could not load the code.') })
    return () => { active = false }
  }, [open, board.id, board.role])
  useEffect(() => {
    if (!open || !dialog) return
    dialog.showModal()
    void boardRepository.getBoardById(user, board.id).then(b => { if (b) setCurrent(b) }).catch(() => setFeedback('Could not refresh members.'))
    return () => { if (dialog.open) dialog.close() }
  }, [open, dialog, user, board.id])
  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true); setFeedback('')
    try { await work() } catch (e) { setFeedback(e instanceof Error ? e.message : 'Request failed.') }
    finally { setBusy(false) }
  }
  async function member(id: string, next: 'editor' | 'viewer' | null) {
    await run(async () => {
      const response = await api<{ board: { members: { userId: string; role: 'editor' | 'viewer' }[] } }>(
        boardApiPath(board.id) + '/members/' + encodeURIComponent(id), next ? json('PATCH', { role: next }) : json('DELETE'))
      setCurrent(b => ({ ...b, members: response.board.members.map(m => ({ ...m, name: b.members?.find(p => p.userId === m.userId)?.name ?? m.userId })) }))
      setFeedback('Member access updated.')
    })
  }
  return <>
    <div className="collaboration-actions">
      <div className="avatar-stack" aria-label={people.length + ' participants'}>{people.slice(0, 3).map(p =>
        <span key={p.id} className="collab-avatar" title={p.name + ' · ' + p.role} style={{ background: p.color }}>{p.name[0]?.toUpperCase()}</span>)}</div>
      <button onClick={() => setOpen(true)} aria-label="Share and participants"><Share2 size={17}/><span>Share</span></button>
    </div>
    {open && <dialog ref={setDialog} className="collaboration-dialog" aria-label="Share and participants" onCancel={e => { e.preventDefault(); setOpen(false); setDialog(null) }}>
      <div className="collab-dialog-title"><div><small>BOARD ACCESS</small><h2>People on this canvas</h2></div><button aria-label="Close dialog" onClick={() => { setOpen(false); setDialog(null) }}><X size={18}/></button></div>
      <p>Online now · {people.length}</p>
      <div className="participant-list">{people.map(p => <div className="participant-row" key={p.id}><span className="collab-avatar" style={{ background: p.color }}>{p.name[0]}</span><div><strong>{p.name}{p.local ? ' (you)' : ''}</strong><small>{p.role} · {p.presence}</small></div></div>)}</div>
      {board.role === 'owner' && <>
        <div className="join-code-panel">
          <h3>Session code</h3>
          <p>Share this four-digit code with people who should edit this board. Access ends when the session expires or you end it.</p>
          {joinCode ? <>
            <strong className="join-code-number">{joinCode.code}</strong>
            <small>Expires {new Date(joinCode.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
            <div className="invite-form">
              <button onClick={() => void run(async () => { await navigator.clipboard.writeText(joinCode.code); setFeedback('Code copied.') })}>Copy code</button>
              <button disabled={busy} onClick={() => {
                if (!window.confirm('Generate a new code? Current code guests will lose access.')) return
                void run(async () => {
                  const next = await api<{ code: string; expiresAt: string }>(boardApiPath(board.id) + '/join-code', json('POST', { rotate: true }))
                  setJoinCode(next); setFeedback('New code generated.')
                })
              }}>New code</button>
            </div>
          </> : <p role="status">Loading code…</p>}
        </div>
        <h3>Members</h3>
        <div className="participant-list">{current.members?.map(m => <div className="participant-row" key={m.userId}><div><strong>{m.name}</strong></div>
          <select disabled={busy} aria-label={'Role for ' + m.name} value={m.role} onChange={e => void member(m.userId, e.target.value as 'editor' | 'viewer')}>
            <option value="editor">Editor</option><option value="viewer">Viewer</option></select>
          <button disabled={busy} onClick={() => void member(m.userId, null)}>Remove</button></div>)}</div>
        <div className="invite-form"><label>Invitation role <select value={role} onChange={e => setRole(e.target.value as 'editor' | 'viewer')}><option value="editor">Editor</option><option value="viewer">Viewer</option></select></label>
          <button disabled={busy} onClick={() => void run(async () => {
            const result = await api<{ invitation: { token: string } }>(boardApiPath(board.id) + '/invitations', json('POST', { role }))
            setLink(location.origin + '/join/' + result.invitation.token)
          })}>Create invitation</button></div>
        {link && <div className="demo-link"><span>Invitation link</span><button onClick={() => void run(async () => { await navigator.clipboard.writeText(link); setFeedback('Link copied.') })}>Copy link</button></div>}
      </>}
      {feedback && <p role="status">{feedback}</p>}
    </dialog>}
  </>
}
