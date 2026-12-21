import { useEffect, useRef, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { X } from 'lucide-react'
import type { Board, BoardBackground, BoardInput } from './types'

export type BoardDialogMode = { type: 'create' } | { type: 'rename' | 'delete'; board: Board }
export function BoardDialog({ mode, close, submit }: {
  mode: BoardDialogMode; close: () => void; submit: (input: BoardInput) => Promise<void>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const board = mode.type === 'create' ? undefined : mode.board
  const [title, setTitle] = useState(board?.title ?? '')
  const [description, setDescription] = useState(board?.description ?? '')
  const [background, setBackground] = useState<BoardBackground>(board?.background ?? 'mint')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const reduced = useReducedMotion()
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close(); previous?.focus() }
  }, [])
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mode.type !== 'delete' && !title.trim()) { setError('Enter a board name.'); return }
    if (busy) return
    setBusy(true)
    try { await submit({ title: title.trim(), description, background }) }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save the board.') }
    finally { setBusy(false) }
  }
  return <dialog ref={ref} className="board-dialog" onCancel={close} aria-labelledby="board-dialog-title">
    <motion.div initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .18 }}>
      <button className="board-dialog-close" aria-label="Close dialog" onClick={close}><X size={20}/></button>
      <div className="landing-kicker">BOARD / {mode.type.toUpperCase()}</div>
      <h2 id="board-dialog-title">{mode.type === 'create' ? 'Create a board' : mode.type === 'rename' ? 'Rename board' : 'Delete board?'}</h2>
      <form onSubmit={onSubmit}>
        {mode.type === 'delete' ? <p>Delete <strong>{board?.title}</strong>? This removes it from the workspace.</p> : <>
          <label>Board name<input autoFocus value={title} maxLength={100} onChange={e => { setTitle(e.target.value); setError('') }} required /></label>
          {mode.type === 'create' && <>
            <label>Description <span className="optional">Optional</span><textarea value={description} maxLength={500} onChange={e => setDescription(e.target.value)}/></label>
            <fieldset><legend>Background</legend><div className="background-options">{(['mint', 'paper', 'carbon'] as const).map(value =>
              <button key={value} type="button" className={`bg-option bg-${value}`} aria-pressed={background === value} onClick={() => setBackground(value)}>{value}</button>)}</div></fieldset>
          </>}
        </>}
        {error && <p role="alert" className="field-error">{error}</p>}
        <div className="dialog-actions"><button type="button" className="dash-secondary" onClick={close}>Cancel</button>
          <button disabled={busy} type="submit" className={mode.type === 'delete' ? 'danger-action' : 'landing-cta small'}>{mode.type === 'create' ? 'Create board' : mode.type === 'rename' ? 'Save name' : 'Delete board'}</button></div>
      </form>
    </motion.div>
  </dialog>
}
