import { useEffect, useRef, useSyncExternalStore, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Bell, Share2, X } from 'lucide-react'
import type { Board } from '../features/boards/types'
import { boardPermissions } from '../features/boards/permissions'
import type { Viewport } from './model'
import type { CollaborationAdapter } from './collaboration'

function useCollaboration(adapter: CollaborationAdapter) {
  return useSyncExternalStore(listener => adapter.subscribe(listener), () => adapter.snapshot())
}
export function CollaboratorCursors({ adapter, view }: { adapter: CollaborationAdapter; view: Viewport }) {
  const { participants } = useCollaboration(adapter)
  const reduceMotion = useReducedMotion()
  return <div className="mock-cursors" aria-hidden="true">{participants.filter(participant => !participant.local && participant.presence === 'online').map(participant =>
    <motion.div key={participant.id} className="mock-cursor" data-world-x={participant.x} data-world-y={participant.y} data-view-x={view.x} data-view-y={view.y} data-zoom={view.zoom} animate={{ x: participant.x * view.zoom + view.x, y: participant.y * view.zoom + view.y }}
      transition={reduceMotion ? { duration: 0 } : { duration: .7, ease: 'easeOut' }} style={{ color: participant.color }}>
      <span className="mock-pointer">◆</span><span className="mock-cursor-name" style={{ background: participant.color }}>{participant.name} · demo</span>
    </motion.div>)}</div>
}
export function CollaborationControls({ adapter, board, onRemoteEdit }: { adapter: CollaborationAdapter; board: Board; onRemoteEdit: () => void }) {
  const snapshot = useCollaboration(adapter)
  const [panel, setPanel] = useState<'share' | 'notices' | null>(null)
  const [invite, setInvite] = useState('')
  const [role, setRole] = useState<'editor' | 'viewer'>('editor')
  const [feedback, setFeedback] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const permissions = boardPermissions(board.role)
  const unread = snapshot.notices.filter(notice => !notice.read).length
  useEffect(() => {
    if (!panel || !dialog.current) return
    const element = dialog.current
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [panel])
  function close() { setPanel(null); setFeedback('') }
  return <>
    <div className="collaboration-actions">
      <div className="avatar-stack" aria-label={`${snapshot.participants.length} simulated participants`}>{snapshot.participants.slice(0, 3).map(participant =>
        <span key={participant.id} className="collab-avatar" title={`${participant.name} · ${participant.role} · ${participant.presence} (demo)`} style={{ background: participant.color }}>{participant.name.slice(0, 1).toUpperCase()}</span>)}</div>
      <button onClick={() => setPanel('notices')} aria-label={`Demo notifications${unread ? `, ${unread} unread` : ''}`}><Bell size={17}/>{unread > 0 && <i>{unread}</i>}</button>
      <button onClick={() => setPanel('share')} aria-label="Share and participants"><Share2 size={17}/><span>Share</span></button>
    </div>
    {panel && <dialog ref={dialog} className="collaboration-dialog" aria-label={panel === 'share' ? 'Demo sharing and participants' : 'Demo notifications'} onCancel={event => { event.preventDefault(); close() }}>
      <div className="collab-dialog-title"><div><small>LOCAL PREVIEW</small><h2>{panel === 'share' ? 'People on this canvas' : 'Activity'}</h2></div><button autoFocus aria-label="Close dialog" onClick={close}><X size={18}/></button></div>
      {panel === 'share' ? <>
        <p className="demo-disclaimer">Participants, invitations and links are simulated. This preview does not connect people or grant board access.</p>
        <div className="participant-list">{snapshot.participants.map(participant => <div className="participant-row" key={participant.id}>
          <span className="collab-avatar" style={{ background: participant.color }}>{participant.name.slice(0, 1).toUpperCase()}</span>
          <div><strong>{participant.name}{participant.local ? ' (you)' : ''}</strong><small>{participant.presence} · {participant.local ? 'local preview' : 'demo'}</small></div>
          {permissions.manageParticipants && !participant.local && participant.role !== 'owner' ? <><select aria-label={`Role for ${participant.name}`} value={participant.role} onChange={event => adapter.changeRole(participant.id, event.target.value as 'editor' | 'viewer')}><option value="editor">Editor</option><option value="viewer">Viewer</option></select>
            <button aria-label={`Remove ${participant.name}`} onClick={() => adapter.remove(participant.id)}>Remove</button></> : <span>{participant.role}</span>}
        </div>)}</div>
        {permissions.manageParticipants && <form className="invite-form" onSubmit={event => { event.preventDefault(); try { adapter.invite(invite, role); setInvite(''); setFeedback('Demo participant added.') } catch (error) { setFeedback(error instanceof Error ? error.message : 'Invitation failed.') } }}>
          <label>Invite to preview <input value={invite} onChange={event => setInvite(event.target.value)} placeholder="Name or email"/></label>
          <select aria-label="Demo invite role" value={role} onChange={event => setRole(event.target.value as 'editor' | 'viewer')}><option value="editor">Editor</option><option value="viewer">Viewer</option></select>
          <button type="submit">Add demo participant</button>
        </form>}
        <div className="demo-link"><span>Demo link · does not grant access</span><button onClick={async () => { try { await navigator.clipboard.writeText(`${location.origin}/boards/${board.id}?demo=1`); setFeedback('Demo link copied. It does not grant access.') } catch { setFeedback('Clipboard unavailable.') } }}>Copy demo link</button></div>
        <button className="simulate-button" onClick={() => { adapter.advance(); if (permissions.editCanvas) onRemoteEdit(); else adapter.recordActivity('Demo collaborator moved a cursor.'); setFeedback('Simulated collaborator activity updated.') }}>Simulate collaborator activity</button>
      </> : <><p className="demo-disclaimer">Activity shown here is generated locally for this preview.</p>
        {snapshot.notices.length ? <><button onClick={() => adapter.markRead()}>Mark all as read</button><div className="notice-list">{snapshot.notices.map(notice => <div key={notice.id} className={notice.read ? 'notice read' : 'notice'}><span>{notice.text}<small>{new Date(notice.at).toLocaleTimeString()}</small></span><button onClick={() => adapter.markRead(notice.id)} disabled={notice.read}>{notice.read ? 'Read' : 'Mark as read'}</button></div>)}</div></> : <p>No demo activity yet.</p>}
      </>}
      {feedback && <p role="status">{feedback}</p>}
    </dialog>}
  </>
}
