import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type WheelEvent } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowLeft, Copy, Eraser, Hand, Highlighter, ImagePlus, MousePointer2, Pen, Redo2, SlidersHorizontal, StickyNote, Trash2, Type, Undo2, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react'
import { useAuth } from '../store/auth'
import { useTheme } from '../store/theme'
import { boardRepository } from '../features/boards/repository'
import type { Board } from '../features/boards/types'
import { boardPermissions } from '../features/boards/permissions'
import { bounds, elementLabel, hitTest, moved, newElement, rotationHandle, screenToWorld, type Document, type Element, type Tool, type Viewport } from './model'
import { localCanvasStorage } from './storage'
import { indexedBoardStorage } from './indexedStorage'
import { ImageAssetCache } from './imageAssets'
import { ImageInsert } from './ImageInsert'
import { MockCollaboration } from './collaboration'
import { CollaborationControls, CollaboratorCursors } from './collaborationUI'
import { applyRemote, commit, createHistory, redo, undo, type History } from './history'
import { render } from './render'
import { legacyFixtures } from '../services/api'
import { deleteImage, readImage, uploadImage } from '../services/images'
import { BoardConnection, normalizeDocument } from './boardConnection'
import { EndCanvasSession, LiveCollaborationControls, LiveCursors, LiveStatus } from './liveCollaborationUI'
import './workspace.css'

const tools: { id: Tool; label: string; icon?: typeof Pen }[] = [
  { id: 'select', label: 'Select', icon: MousePointer2 }, { id: 'hand', label: 'Pan', icon: Hand },
  { id: 'pen', label: 'Pen', icon: Pen }, { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
  { id: 'eraser', label: 'Eraser', icon: Eraser }, { id: 'rectangle', label: 'Rectangle' },
  { id: 'circle', label: 'Circle' }, { id: 'ellipse', label: 'Ellipse' }, { id: 'triangle', label: 'Triangle' },
  { id: 'line', label: 'Line' }, { id: 'arrow', label: 'Arrow' }, { id: 'diamond', label: 'Diamond' },
  { id: 'polygon', label: 'Polygon' }, { id: 'text', label: 'Text', icon: Type }, { id: 'sticky', label: 'Sticky note', icon: StickyNote },
]
type Drag = { type: 'pan' | 'draw' | 'move' | 'resize' | 'rotate' | 'erase'; start: { x: number; y: number }; original?: Element; id?: string; ids?: string[]; before: Document; startAngle?: number }
const isShape = (tool: Tool) => !['select', 'hand', 'pen', 'highlighter', 'eraser', 'text', 'sticky'].includes(tool)

export function Workspace() {
  const { id = '' } = useParams()
  const user = useAuth(s => s.user)!
  const navigate = useNavigate()
  const [board, setBoard] = useState<Board | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    void boardRepository.getBoardById(user, id).then(result => {
      if (active) { if (result) setBoard(result); else setError('Board unavailable.') }
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Board unavailable.') })
    return () => { active = false }
  }, [id, user, attempt])
  const role = useCallback((next: Board['role']) => setBoard(b => b ? { ...b, role: next } : b), [])
  const revoked = useCallback(() => navigate('/dashboard', { replace: true, state: { notice: 'Board access was revoked.' } }), [navigate])
  const ended = useCallback(() => navigate('/dashboard', { replace: true, state: { notice: 'The creator ended the canvas session.' } }), [navigate])
  const refreshBoard = useCallback(() => {
    void boardRepository.getBoardById(user, id).then(b => { if (b) setBoard(b) }).catch(() => {})
  }, [user, id])
  if (error) return <main className="workspace-missing"><Link to="/dashboard">← Back to workspace</Link><h1>Board unavailable</h1><p role="alert">{error}</p><button onClick={() => { setError(''); setAttempt(a => a + 1) }}>Retry</button></main>
  if (!board) return <p role="status">Loading board…</p>
  return <CanvasWorkspace key={id} board={board} onRole={role} onRevoked={revoked} onMetadataChanged={refreshBoard} onEnded={ended}/>
}

function CanvasWorkspace({ board, onRole, onRevoked, onMetadataChanged, onEnded }: { board: Board; onRole: (role: Board['role']) => void; onRevoked: () => void; onMetadataChanged: () => void; onEnded: () => void }) {
  const { id = '' } = useParams()
  const user = useAuth(s => s.user)!
  const theme = useTheme(s => s.theme)
  const boardExists = Boolean(board)
  const [networkState, setNetworkState] = useState('connecting')
  const editable = boardPermissions(board.role).editCanvas && (legacyFixtures || (networkState !== 'conflict' && networkState !== 'revoked'))
  const [collaboration] = useState(() => legacyFixtures ? new MockCollaboration(board, user) : null)
  const [connection, setConnection] = useState<BoardConnection | null>(null)
  const connectionRef = useRef<BoardConnection | null>(null)
  const deferred = useRef<Document | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [initial] = useState(() => {
    try { return { history: createHistory(legacyFixtures ? localCanvasStorage.load(user.id, id) : { version: 1, elements: [] }), error: '' } }
    catch (error) { return { history: createHistory({ version: 1, elements: [] }), error: error instanceof Error ? error.message : 'Canvas unavailable.' } }
  })
  const [history, setHistory] = useState<History>(initial.history)
  const [loadError, setLoadError] = useState(initial.error)
  const [ready, setReady] = useState(false)
  const [saveStatus, setSaveStatus] = useState('Loading local canvas…')
  const [savedDocument, setSavedDocument] = useState<Document | null>(null)
  const [tool, setTool] = useState<Tool>('select')
  const [selected, setSelected] = useState<string[]>([])
  const [view, setView] = useState<Viewport>({ x: 80, y: 65, zoom: 1 })
  const [stroke, setStroke] = useState('#111418')
  const [fill, setFill] = useState('#B7F3D0')
  const [width, setWidth] = useState(3)
  const [fontSize, setFontSize] = useState(24)
  const [opacity, setOpacity] = useState(1)
  const [editing, setEditing] = useState<string | null>(null)
  const [insertingImage, setInsertingImage] = useState(false)
  const [propertiesOpen, setPropertiesOpen] = useState(false)
  const [renderVersion, setRenderVersion] = useState(0)
  const imageCache = useMemo(() => new ImageAssetCache(user.id, id, () => setRenderVersion(value => value + 1),
    legacyFixtures ? undefined : assetId => readImage(id, assetId)), [user.id, id])
  const canvas = useRef<HTMLCanvasElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const erasePreview = useRef<Document | null>(null)
  const doc = history.present
  const currentDocument = useRef(doc)
  const mounted = useRef(true)
  useEffect(() => { currentDocument.current = doc }, [doc])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const lastSaved = useRef<Document | null>(null)
  const visibleSaveStatus = doc !== savedDocument && saveStatus === 'Saved locally' ? 'Saving locally…' : saveStatus
  const documentForExit = useRef(doc)
  useEffect(() => { documentForExit.current = doc }, [doc])
  useEffect(() => () => {
    if (legacyFixtures && ready && !loadError && documentForExit.current !== lastSaved.current)
      void indexedBoardStorage.save(user.id, id, documentForExit.current).catch(() => undefined)
  }, [ready, loadError, user.id, id])
  const objectOptions = useMemo(() => doc.elements.map((element, index) => <option key={element.id} value={element.id}>{elementLabel(element, index)}</option>), [doc.elements])
  const selectedElement = doc.elements.find(e => selected.includes(e.id))
  const missingImages = doc.elements.filter(element => element.type === 'image' && element.assetId && imageCache.get(element.assetId) === null).length
  const selectedIndex = selectedElement ? doc.elements.findIndex(e => e.id === selectedElement.id) : -1
  const apply = (next: Document) => {
    connectionRef.current?.enqueue(next, doc)
    setHistory(h => commit(h, next))
  }
  function travel(direction: 'undo' | 'redo') {
    const next = direction === 'undo' ? undo(history) : redo(history)
    connectionRef.current?.enqueue(next.present, doc)
    setHistory(next)
  }
  useEffect(() => {
    if (legacyFixtures) return
    const session = new BoardConnection(id, user.id, (document, initialLoad) => {
      if (drag.current) { deferred.current = document; return }
      setHistory(h => initialLoad ? createHistory(document) : applyRemote(h, document))
      setReady(true); setSavedDocument(document)
    }, onRole, onRevoked, onMetadataChanged, onEnded)
    connectionRef.current = session; setConnection(session); session.start()
    const unsubscribe = session.subscribe(() => setNetworkState(session.snapshot()))
    return () => { unsubscribe(); session.stop(); connectionRef.current = null }
  }, [id, user.id, onRole, onRevoked, onMetadataChanged, onEnded])
  useEffect(() => {
    if (!legacyFixtures) return
    let active = true
    void indexedBoardStorage.load(user.id, id).then(document => {
      if (!active) return
      lastSaved.current = document
      setSavedDocument(document); setHistory(createHistory(document)); setLoadError(''); setReady(true); setSaveStatus('Saved locally')
    }).catch(error => {
      if (!active) return
      setLoadError(error instanceof Error ? error.message : 'Canvas could not be loaded.'); setReady(true)
    })
    return () => { active = false }
  }, [user.id, id])
  useEffect(() => { imageCache.activate(); return () => imageCache.dispose() }, [imageCache])
  useEffect(() => { for (const element of doc.elements) if (element.type === 'image' && element.assetId) void imageCache.ensure(element.assetId) }, [doc.elements, imageCache])
  useEffect(() => {
    if (!collaboration) return
    const timer = window.setInterval(() => collaboration.advance(), 1800)
    return () => window.clearInterval(timer)
  }, [collaboration])
  useEffect(() => {
    if (!collaboration) return
    return collaboration.subscribeEvents(event => {
      if (event.type !== 'object.changed' || !event.targetId || event.boardId !== id) return
      setHistory(history => applyRemote(history, { ...history.present, elements: history.present.elements.map(element =>
        element.id === event.targetId ? moved(element, event.deltaX ?? 0, event.deltaY ?? 0) : element) }))
    })
  }, [collaboration, id])
  useEffect(() => {
    if (!legacyFixtures) return
    if (loadError || !boardExists || !ready || history.present === lastSaved.current) return
    const timer = window.setTimeout(() => {
      setSaveStatus('Saving locally…')
      void indexedBoardStorage.save(user.id, id, history.present).then(() => { lastSaved.current = history.present; setSavedDocument(history.present); setSaveStatus('Saved locally') })
        .catch(error => setSaveStatus(`Save failed: ${error instanceof Error ? error.message : 'storage unavailable'}`))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [history.present, user.id, id, boardExists, loadError, ready])
  useEffect(() => {
    const host = holder.current, element = canvas.current
    if (!host || !element) return
    const observer = new ResizeObserver(() => {
      const rect = host.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
      element.width = Math.max(1, Math.round(rect.width * dpr)); element.height = Math.max(1, Math.round(rect.height * dpr))
      element.style.width = rect.width + 'px'; element.style.height = rect.height + 'px'
      const ctx = element.getContext('2d')
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      setView(current => ({ ...current }))
    })
    observer.observe(host)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const element = canvas.current, host = holder.current
    if (!element || !host) return
    const ctx = element.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const frame = requestAnimationFrame(() => render(ctx, doc.elements, view, selected, editable, imageCache))
    return () => cancelAnimationFrame(frame)
  }, [doc, view, selected, theme, editable, imageCache, renderVersion])
  function point(event: PointerEvent<HTMLCanvasElement> | MouseEvent<HTMLCanvasElement>) {
    const r = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - r.left, y: event.clientY - r.top }
  }
  function eraseAlongPath(from: { x: number; y: number }, to: { x: number; y: number }) {
    const source = erasePreview.current
    if (!source) return
    const distance = Math.hypot(to.x - from.x, to.y - from.y) * view.zoom
    const steps = Math.max(1, Math.ceil(distance / 6))
    const points = Array.from({ length: steps + 1 }, (_, index) => ({
      x: from.x + (to.x - from.x) * index / steps,
      y: from.y + (to.y - from.y) * index / steps,
    }))
    const remaining = source.elements.filter(element => !points.some(p => hitTest(element, p, 4 / view.zoom)))
    if (remaining.length === source.elements.length) return
    const next = { ...source, elements: remaining }
    erasePreview.current = next
    setHistory(history => ({ ...history, present: next }))
    setSelected(ids => ids.filter(id => remaining.some(element => element.id === id)))
  }
  function down(event: PointerEvent<HTMLCanvasElement>) {
    if (!board || loadError || !ready) return
    if (event.button !== 0 && event.button !== 1) return
    const screen = point(event), world = screenToWorld(screen, view)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (tool === 'hand' || event.button === 1 || !editable) { drag.current = { type: 'pan', start: screen, before: doc }; return }
    if (tool === 'select') {
      if (selected.length === 1) {
        const active = doc.elements.find(e => e.id === selected[0])
        if (active?.type === 'shape') {
          const handle = rotationHandle(active, view)
          if (Math.hypot(screen.x - handle.x, screen.y - handle.y) <= 13) {
            const b = bounds(active), cx = b.x + b.w / 2, cy = b.y + b.h / 2
            drag.current = { type: 'rotate', start: world, id: active.id, original: active, before: doc,
              startAngle: Math.atan2(world.y - cy, world.x - cx) }
            return
          }
        }
      }
      const found = [...doc.elements].reverse().find(e => hitTest(e, world))
      if (!found) { setSelected([]); return }
      const ids = event.shiftKey ? Array.from(new Set([...selected, found.id])) : selected.includes(found.id) ? selected : [found.id]
      setSelected(ids)
      const b = bounds(found), resize = selected.includes(found.id) && Math.abs(world.x - (b.x + b.w)) < 14 / view.zoom && Math.abs(world.y - (b.y + b.h)) < 14 / view.zoom
      drag.current = { type: resize ? 'resize' : 'move', start: world, id: found.id, ids, original: found, before: doc }
      return
    }
    if (tool === 'eraser') {
      drag.current = { type: 'erase', start: world, before: doc }
      erasePreview.current = doc
      eraseAlongPath(world, world)
      return
    }
    if (tool === 'text' || tool === 'sticky') {
      const e = newElement(tool, world.x, world.y, { w: tool === 'sticky' ? 180 : 240, h: tool === 'sticky' ? 160 : 60,
        text: tool === 'sticky' ? 'New note' : 'Double-click to edit', stroke, fill, width, fontSize, opacity })
      apply({ ...doc, elements: [...doc.elements, e] }); setSelected([e.id]); setTool('select'); setEditing(e.id); return
    }
    const type = isShape(tool) ? 'shape' : 'stroke'
    const e = newElement(type, world.x, world.y, { shape: isShape(tool) ? tool as Element['shape'] : undefined,
      points: type === 'stroke' ? [world] : undefined, stroke, fill: type === 'stroke' ? 'transparent' : fill,
      width: tool === 'highlighter' ? Math.max(12, width * 4) : width, opacity: tool === 'highlighter' ? .4 : opacity, fontSize })
    drag.current = { type: 'draw', start: world, id: e.id, before: doc }
    setHistory(h => ({ ...h, present: { ...h.present, elements: [...h.present.elements, e] } }))
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current
    const worldCursor = screenToWorld(point(event), view)
    connectionRef.current?.cursor(worldCursor.x, worldCursor.y)
    if (!current) return
    const screen = point(event)
    if (current.type === 'pan') { setView(v => ({ ...v, x: v.x + screen.x - current.start.x, y: v.y + screen.y - current.start.y })); current.start = screen; return }
    const world = screenToWorld(screen, view)
    if (current.type === 'erase') {
      eraseAlongPath(current.start, world)
      current.start = world
      return
    }
    if (current.type === 'draw') {
      setHistory(h => ({ ...h, present: { ...h.present, elements: h.present.elements.map(e => e.id !== current.id ? e :
        e.type === 'stroke' ? { ...e, points: [...((e.points?.length ?? 0) >= 5000
          ? e.points!.filter((_, index) => index % 2 === 0) : e.points ?? []),
          { x: Math.round(world.x * 100) / 100, y: Math.round(world.y * 100) / 100 }] }
          : { ...e, w: world.x - current.start.x, h: world.y - current.start.y }) } }))
    } else if (current.original) {
      const dx = world.x - current.start.x, dy = world.y - current.start.y
      setHistory(h => ({ ...h, present: { ...h.present, elements: current.before.elements.map(e => {
        if (current.type === 'move') return current.ids?.includes(e.id) ? moved(e, dx, dy) : e
        if (e.id !== current.id) return e
        if (current.type === 'rotate') {
          const b = bounds(current.original!), angle = Math.atan2(world.y - b.y - b.h / 2, world.x - b.x - b.w / 2)
          const rotation = current.original!.rotation + angle - (current.startAngle ?? 0)
          return { ...current.original!, rotation: Math.atan2(Math.sin(rotation), Math.cos(rotation)) }
        }
        const nextWidth = Math.max(10, current.original!.w + dx)
        return current.original!.type === 'image' ? { ...current.original!, w: nextWidth,
          h: nextWidth * (current.original!.intrinsicHeight ?? 1) / (current.original!.intrinsicWidth ?? 1) }
          : { ...current.original!, w: nextWidth, h: Math.max(10, current.original!.h + dy) }
      }) } }))
    }
  }
  function up() {
    if (!drag.current) return
    const previous = drag.current.before
    if (drag.current.type !== 'pan') {
      const next = drag.current.type === 'erase' ? erasePreview.current ?? doc : legacyFixtures ? doc : normalizeDocument(doc)
      if (next !== previous) {
        connectionRef.current?.enqueue(next, previous)
        setHistory(h => ({ ...commit({ ...h, present: previous }, next), future: [] }))
      }
    }
    drag.current = null
    erasePreview.current = null
    if (deferred.current) {
      const latest = connectionRef.current?.document() ?? deferred.current
      deferred.current = null
      setHistory(h => applyRemote(h, latest))
    }
  }
  function wheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault()
    if (event.ctrlKey || event.metaKey) {
      const r = event.currentTarget.getBoundingClientRect(), p = { x: event.clientX - r.left, y: event.clientY - r.top }
      setView(v => {
        const zoom = Math.max(.2, Math.min(4, v.zoom * Math.exp(-event.deltaY * .002)))
        const world = screenToWorld(p, v)
        return { x: p.x - world.x * zoom, y: p.y - world.y * zoom, zoom }
      })
    } else setView(v => ({ ...v, x: v.x - event.deltaX, y: v.y - event.deltaY }))
  }
  function changeElement(change: Partial<Element>) {
    if (!editable || !selected.length) return
    apply({ ...doc, elements: doc.elements.map(e => selected.includes(e.id) ? { ...e, ...change } : e) })
  }
  function deleteSelected() {
    if (!editable || !selected.length) return
    apply({ ...doc, elements: doc.elements.filter(e => !selected.includes(e.id)) }); setSelected([])
  }
  function duplicateSelected() {
    if (!editable || !selected.length) return
    const copies = doc.elements.filter(e => selected.includes(e.id)).map(e => ({ ...moved(e, 24, 24), id: crypto.randomUUID() }))
    apply({ ...doc, elements: [...doc.elements, ...copies] }); setSelected(copies.map(e => e.id))
  }
  function fit() {
    if (!holder.current || !doc.elements.length) { setView({ x: 80, y: 65, zoom: 1 }); return }
    const all = doc.elements.map(bounds), minX = Math.min(...all.map(b => b.x)), minY = Math.min(...all.map(b => b.y))
    const maxX = Math.max(...all.map(b => b.x + b.w)), maxY = Math.max(...all.map(b => b.y + b.h))
    const w = holder.current.clientWidth, h = holder.current.clientHeight
    const zoom = Math.min(2, Math.max(.2, Math.min((w - 100) / Math.max(1, maxX - minX), (h - 100) / Math.max(1, maxY - minY))))
    setView({ x: w / 2 - (minX + maxX) / 2 * zoom, y: h / 2 - (minY + maxY) / 2 * zoom, zoom })
  }
  async function placeImage(blob: Blob, preview: { name: string; width: number; height: number }) {
    if (!editable || !ready) throw new Error('This board is not editable.')
    const uploaded = legacyFixtures ? null : await uploadImage(id, blob, preview.name, setUploadProgress)
    const assetId = uploaded?.id ?? crypto.randomUUID()
    if (!mounted.current) {
      if (uploaded) await deleteImage(id, assetId).catch(() => {})
      throw new Error('Board closed before image placement.')
    }
    if (legacyFixtures) await indexedBoardStorage.putImage(user.id, id, assetId, blob)
    const intrinsicWidth = uploaded?.width ?? preview.width, intrinsicHeight = uploaded?.height ?? preview.height
    const scale = Math.min(1, 320 / intrinsicWidth, 240 / intrinsicHeight)
    const w = intrinsicWidth * scale, h = intrinsicHeight * scale
    const center = screenToWorld({ x: (holder.current?.clientWidth ?? 800) / 2, y: (holder.current?.clientHeight ?? 600) / 2 }, view)
    const image = newElement('image', center.x - w / 2, center.y - h / 2, { w, h, assetId, alt: preview.name,
      intrinsicWidth, intrinsicHeight, fill: 'transparent' })
    const latest = currentDocument.current
    const next = { ...latest, elements: [...latest.elements, image] }
    connectionRef.current?.enqueue(next, latest)
    setHistory(h => commit(h, next)); setSelected([image.id]); setTool('select')
  }
  function simulateRemoteEdit() {
    const target = selectedElement ?? doc.elements[0]
    collaboration?.simulateRemoteChange(target?.id)
  }
  useEffect(() => {
    function key(event: KeyboardEvent) {
      const target = event.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || editing) return
      if (event.key === 'Escape') { setSelected([]); setTool('select') }
      if (!editable) return
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected.length) { event.preventDefault(); deleteSelected() }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); travel(event.shiftKey ? 'redo' : 'undo') }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') { event.preventDefault(); duplicateSelected() }
      if (target === canvas.current && selected.length && /^Arrow(Left|Right|Up|Down)$/.test(event.key)) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
        apply({ ...doc, elements: doc.elements.map(e => selected.includes(e.id) ? moved(e, dx, dy) : e) })
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return <div className="workspace">
    <header className="workspace-top"><Link to="/dashboard" aria-label="Back to workspace"><ArrowLeft size={20}/></Link><h1>{board.title}</h1>
      <span className="workspace-status" role="status">{loadError || (connection ? <LiveStatus connection={connection}/> : visibleSaveStatus)}</span><span className="role-label">{board.role}</span>
      {collaboration && <CollaborationControls adapter={collaboration} board={board} onRemoteEdit={simulateRemoteEdit}/>}
      {connection && <LiveCollaborationControls connection={connection} board={board}/>}
      {connection && board.role === 'owner' && <EndCanvasSession connection={connection}/>}
      {editable && <button onClick={() => setInsertingImage(true)} disabled={!ready || !!loadError} aria-label="Insert image"><ImagePlus size={18}/></button>}
      <button onClick={() => travel('undo')} disabled={!editable || !ready || !!loadError || !history.past.length} aria-label="Undo"><Undo2 size={18}/></button>
      <button onClick={() => travel('redo')} disabled={!editable || !ready || !!loadError || !history.future.length} aria-label="Redo"><Redo2 size={18}/></button>
    </header>
    <div className="workspace-body">
      <nav className="workspace-tools" aria-label="Drawing tools">{tools.map(item => {
        const Icon = item.icon
        return <button key={item.id} title={item.label} aria-label={item.label} aria-pressed={tool === item.id} disabled={!ready || !!loadError || (!editable && item.id !== 'select' && item.id !== 'hand')}
          onClick={() => { setTool(item.id); setSelected([]) }}>{Icon ? <Icon size={19}/> : <span className="tool-symbol">{item.label[0]}</span>}</button>
      })}</nav>
      <div ref={holder} className="canvas-holder" onWheel={wheel}>
        <button className="mobile-properties-toggle" aria-label={propertiesOpen ? 'Hide properties' : 'Show properties'} aria-expanded={propertiesOpen} onClick={() => setPropertiesOpen(open => !open)}><SlidersHorizontal size={18}/></button>
        <canvas ref={canvas} tabIndex={0} aria-label={`Whiteboard canvas for ${board.title}${selectedElement ? `. Selected ${elementLabel(selectedElement, selectedIndex)}. Arrow keys move, Shift plus arrow moves faster, Delete removes.` : '. Select an object in the Objects list to edit it.'}`} role="img" data-tool={tool}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={event => {
            if (!editable) return
            const p = screenToWorld(point(event), view)
            const found = [...doc.elements].reverse().find(e => (e.type === 'text' || e.type === 'sticky') && hitTest(e, p))
            if (found) { setSelected([found.id]); setEditing(found.id) }
          }}/>
        {collaboration && <CollaboratorCursors adapter={collaboration} view={view}/>}
        {connection && <LiveCursors connection={connection} view={view}/>}
        {!doc.elements.length && <div className="canvas-hint">Choose a tool to start drawing</div>}
        {missingImages > 0 && <div className="canvas-image-warning" role="alert">{missingImages} local image{missingImages === 1 ? '' : 's'} could not be loaded. The canvas document was preserved.</div>}
        <div className="canvas-zoom"><button aria-label="Zoom out" onClick={() => setView(v => ({ ...v, zoom: Math.max(.2, v.zoom / 1.2) }))}><ZoomOut size={17}/></button>
          <span>{Math.round(view.zoom * 100)}%</span><button aria-label="Zoom in" onClick={() => setView(v => ({ ...v, zoom: Math.min(4, v.zoom * 1.2) }))}><ZoomIn size={17}/></button>
          <button aria-label="Fit content" onClick={fit}><Maximize2 size={17}/></button></div>
      </div>
      <motion.aside className="workspace-properties" data-open={propertiesOpen} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="properties-title">Properties</div>
        <label className="object-picker-label" htmlFor="canvas-object-picker">Objects</label>
        <select id="canvas-object-picker" className="object-picker" value={selectedElement?.id ?? ''} onChange={event => { setSelected(event.target.value ? [event.target.value] : []); setTool('select') }}>
          <option value="">{doc.elements.length ? 'Choose an object' : 'No objects yet'}</option>
          {objectOptions}
        </select>
        {selectedElement && <button className="property-action" onClick={() => canvas.current?.focus()}>Focus {elementLabel(selectedElement, selectedIndex)} on canvas</button>}
        {editable && ready && !loadError ? <>
          <label>Stroke <input aria-label="Stroke color" type="color" value={selectedElement?.stroke ?? stroke} onChange={e => { setStroke(e.target.value); changeElement({ stroke: e.target.value }) }}/></label>
          {(selectedElement?.type === 'shape' || selectedElement?.type === 'sticky' || ['rectangle','circle','ellipse','triangle','diamond','polygon','sticky'].includes(tool)) &&
            <label>Fill <input aria-label="Fill color" type="color" value={selectedElement?.fill === 'transparent' ? '#B7F3D0' : selectedElement?.fill ?? fill} onChange={e => { setFill(e.target.value); changeElement({ fill: e.target.value }) }}/></label>}
          {(selectedElement?.type === 'stroke' || selectedElement?.type === 'shape' || ['pen','highlighter','rectangle','line','arrow'].includes(tool)) &&
            <label>Stroke width <input aria-label="Stroke width" type="range" min="1" max="24" value={selectedElement?.width ?? width} onChange={e => { setWidth(Number(e.target.value)); changeElement({ width: Number(e.target.value) }) }}/></label>}
          <label>Opacity <input aria-label="Opacity" type="range" min=".1" max="1" step=".1" value={selectedElement?.opacity ?? opacity} onChange={e => { setOpacity(Number(e.target.value)); changeElement({ opacity: Number(e.target.value) }) }}/></label>
          {(selectedElement?.type === 'text' || selectedElement?.type === 'sticky' || tool === 'text' || tool === 'sticky') &&
            <label>Font size <input aria-label="Font size" type="number" min="12" max="96" value={selectedElement?.fontSize ?? fontSize} onChange={e => { setFontSize(Number(e.target.value)); changeElement({ fontSize: Number(e.target.value) }) }}/></label>}
          {selectedElement && <>
            {selectedElement.type === 'shape' && <label>Rotation <input aria-label="Rotation" type="range" min="-3.14" max="3.14" step=".01" value={selectedElement.rotation} onChange={e => changeElement({ rotation: Number(e.target.value) })}/></label>}
            {(selectedElement.type === 'text' || selectedElement.type === 'sticky') && <>
              <button className="property-action" onClick={() => setEditing(selectedElement.id)}>Edit text</button></>}
            <button className="property-action" onClick={duplicateSelected}><Copy size={15}/> Duplicate</button>
            <button className="property-action danger" onClick={deleteSelected}><Trash2 size={15}/> Delete</button>
          </>}
        </> : <p>{loadError ? 'Canvas storage unavailable' : !ready ? 'Loading canvas…' : 'View only'}</p>}
      </motion.aside>
    </div>
    {editing && (() => {
      const e = doc.elements.find(element => element.id === editing)
      if (!e) return null
      return <dialog open className="text-editor"><form onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); changeElement({ text: String(data.get('content') ?? '') }); setEditing(null) }}>
        <h2>Edit {e.type === 'sticky' ? 'note' : 'text'}</h2><textarea name="content" aria-label="Text content" defaultValue={e.text} autoFocus maxLength={2000}/>
        <div><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit">Save text</button></div>
      </form></dialog>
    })()}
    {insertingImage && <ImageInsert onClose={() => { setInsertingImage(false); setUploadProgress(0) }} onPlace={placeImage} progress={legacyFixtures ? undefined : uploadProgress}/>}
  </div>
}
