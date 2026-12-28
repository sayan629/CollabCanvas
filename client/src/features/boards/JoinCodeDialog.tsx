import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { api, json } from '../../services/api'

export function JoinCodeDialog({ close, joined }: { close: () => void; joined: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!/^\d{4}$/.test(code)) { setError('Enter the four-digit code.'); return }
    setBusy(true); setError('')
    try {
      const result = await api<{ board: { id: string } }>('/api/v1/join/code', json('POST', { code }))
      joined(result.board.id)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not join the board.') }
    finally { setBusy(false) }
  }
  return <dialog ref={dialog} className="board-dialog" onCancel={close} aria-labelledby="join-code-title">
    <button className="board-dialog-close" aria-label="Close dialog" onClick={close}><X size={20}/></button>
    <div className="landing-kicker">BOARD ACCESS</div>
    <h2 id="join-code-title">Join a board</h2>
    <form onSubmit={event => void submit(event)}>
      <p>Enter the four-digit session code shared by the board owner.</p>
      <label>Session code<input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={4}
        value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '')); setError('') }} /></label>
      {error && <p role="alert" className="field-error">{error}</p>}
      <button className="landing-cta small" disabled={busy}>{busy ? 'Joining…' : 'Join board'}</button>
    </form>
  </dialog>
}
