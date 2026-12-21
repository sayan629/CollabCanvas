import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { previewImage } from './imageAssets'

type Preview = { name: string; width: number; height: number; url: string }
export function ImageInsert({ onClose, onPlace, progress }: { onClose: () => void; onPlace: (blob: Blob, preview: Preview) => Promise<void>; progress?: number }) {
  const file = useRef<Blob | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const url = useRef<string | null>(null)
  const alive = useRef(true)
  const requestNumber = useRef(0)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [])
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (url.current) URL.revokeObjectURL(url.current) } }, [])
  async function choose(input: File | undefined) {
    const currentRequest = ++requestNumber.current
    if (url.current) { URL.revokeObjectURL(url.current); url.current = null }
    file.current = null; setPreview(null); setError('')
    if (!input) return
    setLoading(true)
    try {
      const result = await previewImage(input)
      if (!alive.current || currentRequest !== requestNumber.current) { URL.revokeObjectURL(result.url); return }
      file.current = result.blob; url.current = result.url
      setPreview({ name: result.name, width: result.width, height: result.height, url: result.url })
    } catch (problem) { if (alive.current && currentRequest === requestNumber.current) setError(problem instanceof Error ? problem.message : 'Image preview failed.') }
    finally { if (alive.current && currentRequest === requestNumber.current) setLoading(false) }
  }
  async function place() {
    if (!file.current || !preview || loading) return
    setLoading(true); setError('')
    try { await onPlace(file.current, preview); onClose() }
    catch (problem) { if (alive.current) setError(problem instanceof Error ? problem.message : 'Image could not be stored.') }
    finally { if (alive.current) setLoading(false) }
  }
  return <dialog ref={dialog} className="image-dialog" aria-label="Insert local image" onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="collab-dialog-title"><div><small>LOCAL IMAGE</small><h2>Place an image</h2></div><button autoFocus aria-label="Close image dialog" onClick={onClose}><X size={18}/></button></div>
    <p>PNG, JPEG or WEBP · up to 10 MB.{progress === undefined ? ' The image stays in this browser preview.' : ''}</p>
    <label>Choose image <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => void choose(event.target.files?.[0])}/></label>
    {loading && <p role="status">{progress === undefined ? 'Processing image…' : `Uploading image · ${progress}%`}</p>}
    {error && <p role="alert">{error}</p>}
    {preview && <div className="image-preview"><img src={preview.url} alt={`Preview of ${preview.name}`}/><strong>{preview.name}</strong><span>{preview.width} × {preview.height} pixels</span></div>}
    <button className="image-place" disabled={!preview || loading} onClick={() => void place()}>Place on canvas</button>
  </dialog>
}
