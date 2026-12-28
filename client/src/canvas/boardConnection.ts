import { io, type Socket } from 'socket.io-client'
import { apiOrigin, ApiFailure } from '../services/api'
import { sessionToken } from '../services/session'
import type { Change } from './history'
import { emptyDocument, type Document, type Element } from './model'
import type { BoardRole } from '../features/boards/types'
import type { Participant } from './collaboration'

type Data = Omit<Element, 'id'>
type WireElement = { id: string; data: Data }
type Operation = { type: 'create'; element: WireElement } | { type: 'update'; elementId: string; changes: Partial<Data> } | { type: 'delete'; elementId: string }
type Pending = { id: string; changes: Change[]; operations: Operation[]; revision?: number }
type Snapshot = { revision: number; elements: WireElement[]; operations: { operationId: string; status: 'committed' | 'unknown' }[] }
type MutationEvent = { boardId: string; operationId: string; revision: number; operation: Operation; operationIndex: number; operationCount: number }
type Ack<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } }
type User = { userId: string; name: string; role: BoardRole; presence: 'online' | 'idle' }
export type ConnectionState = 'connecting' | 'connected' | 'saving' | 'offline' | 'conflict' | 'revoked'
function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  if (value && typeof value === 'object') return '{' + Object.entries(value).filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => JSON.stringify(k) + ':' + stable(v)).join(',') + '}'
  return JSON.stringify(value) ?? 'null'
}
const equal = (a?: Element, b?: Element) => a && b ? a.id === b.id && stable(wire(a)) === stable(wire(b)) : a === b
function wire(element: Element): Data {
  const { id: _id, ...data } = element
  void _id
  // Canvas permits transparent fills and signed drag dimensions.
  if (data.fill === 'transparent') data.fill = '#00000000'
  if (data.type === 'shape' && data.shape !== 'line' && data.shape !== 'arrow') {
    if (data.w < 0) { data.x += data.w; data.w = -data.w }
    if (data.h < 0) { data.y += data.h; data.h = -data.h }
  }
  // The API uses nonnegative dimensions. Preserve line direction with rotation.
  if (data.type === 'shape' && (data.shape === 'line' || data.shape === 'arrow') && (data.w < 0 || data.h < 0)) {
    const angle = Math.atan2(data.h, data.w), length = Math.hypot(data.w, data.h)
    const cx = data.x + data.w / 2, cy = data.y + data.h / 2
    data.w = length; data.h = 0; data.x = cx - length / 2; data.y = cy
    data.rotation += angle
  }
  return data
}
function decode(e: WireElement): Element { return { id: e.id, ...e.data, fill: e.data.fill === '#00000000' ? 'transparent' : e.data.fill } }
export function normalizeDocument(doc: Document): Document {
  return { ...doc, elements: doc.elements.map(e => decode({ id: e.id, data: wire(e) })) }
}
function changesBetween(a: Document, b: Document): Change[] {
  const old = new Map(a.elements.map(e => [e.id, e])), next = new Map(b.elements.map(e => [e.id, e]))
  return [...new Set([...old.keys(), ...next.keys()])].flatMap(id => equal(old.get(id), next.get(id)) ? [] : [{ id, before: old.get(id), after: next.get(id) }])
}
function operations(changes: Change[]): Operation[] {
  return changes.map(c => !c.after ? { type: 'delete', elementId: c.id }
    : !c.before ? { type: 'create', element: { id: c.id, data: wire(c.after) } }
    : { type: 'update', elementId: c.id, changes: (() => { const data = wire(c.after); const { type, ...rest } = data; void type; return rest })() })
}
function project(doc: Document, changes: Change[]): Document {
  const map = new Map(changes.map(c => [c.id, c.after]))
  const elements = doc.elements.flatMap(e => map.has(e.id) ? map.get(e.id) ? [map.get(e.id)!] : [] : [e])
  const ids = new Set(doc.elements.map(e => e.id))
  for (const c of changes) if (c.after && !ids.has(c.id)) elements.push(c.after)
  return { ...doc, elements }
}
const colors = ['#ac61de', '#ed7954', '#2589bb', '#997b21']
export class BoardConnection {
  private socket: Socket
  private base = emptyDocument()
  private visible = emptyDocument()
  private revision = 0
  private queue: Pending[] = []
  private running = false
  private needsSync = true
  private joined = false
  private stopped = false
  private conflict = false
  private invalidRecovery = false
  private role: BoardRole = 'viewer'
  private key: string
  private lastCursor = 0
  private state: ConnectionState = 'connecting'
  private participants: Participant[] = []
  private listeners = new Set<() => void>()
  private batches = new Map<string, { revision: number; count: number; operations: Map<number, Operation> }>()
  constructor(private boardId: string, private userId: string,
    private onDocument: (doc: Document, initial: boolean) => void,
    private onRole: (role: BoardRole) => void, private onRevoked: () => void, private onMetadataChanged: () => void, private onEnded: () => void) {
    this.key = 'collabcanvas-pending:' + userId + ':' + boardId
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(this.key) ?? '[]')
      if (!Array.isArray(stored) || stored.some(p => !p || typeof p.id !== 'string' || !Array.isArray(p.changes) || !Array.isArray(p.operations)))
        this.invalidRecovery = true
      else this.queue = stored as Pending[]
    } catch { this.invalidRecovery = true }
    this.socket = io(apiOrigin || undefined, { withCredentials: !apiOrigin, autoConnect: false,
      auth: callback => callback(apiOrigin && sessionToken() ? { token: sessionToken() } : {}) })
    this.socket.on('connect', () => { this.joined = false; this.needsSync = true; void this.connect() })
    this.socket.on('disconnect', reason => {
      this.joined = false; this.setState('offline')
      if (reason === 'io server disconnect' && !this.stopped) window.dispatchEvent(new Event('collabcanvas:session-expired'))
    })
    this.socket.on('connect_error', (error: Error & { data?: { code?: string } }) => {
      this.setState('offline')
      if (error.data?.code === 'UNAUTHENTICATED') window.dispatchEvent(new Event('collabcanvas:session-expired'))
    })
    this.socket.on('users:updated', (p: { boardId: string; users: User[] }) => {
      if (p.boardId !== boardId) return
      const previous = new Map(this.participants.map(u => [u.id, u]))
      this.participants = p.users.map((u, i) => ({ id: u.userId, name: u.name, role: u.role, presence: u.presence,
        local: u.userId === userId, color: colors[i % colors.length], x: previous.get(u.userId)?.x ?? 0, y: previous.get(u.userId)?.y ?? 0 }))
      const me = this.participants.find(u => u.local)
      if (me) this.setRole(me.role)
      this.publish()
    })
    this.socket.on('cursor:updated', (p: { boardId: string; userId: string; x: number; y: number }) => {
      if (p.boardId !== boardId) return
      this.participants = this.participants.map(u => u.id === p.userId ? { ...u, x: p.x, y: p.y } : u); this.publish()
    })
    for (const event of ['element:created', 'element:updated', 'element:deleted'])
      this.socket.on(event, (payload: MutationEvent) => this.receive(payload))
    this.socket.on('board:terminated', (p: { boardId: string }) => {
      if (p.boardId !== boardId) return
      this.joined = false; this.stopped = true; this.socket.disconnect(); this.onEnded()
    })
    this.socket.on('board:sync:required', (p: { boardId: string; reason: string }) => {
      if (p.boardId !== boardId) return
      if (p.reason === 'access-revoked') { this.revoke(); return }
      if (p.reason === 'board-changed') this.onMetadataChanged()
      this.needsSync = true; void this.pump()
    })
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  snapshot = () => this.state
  people = () => this.participants
  private publish() { this.listeners.forEach(f => f()) }
  private setRole(role: BoardRole) { this.role = role; this.onRole(role) }
  private receive(event: MutationEvent) {
    if (event.boardId !== this.boardId || event.revision <= this.revision) return
    // The acknowledgement confirms our own batch. Remote batches still
    // trigger recovery while local work is pending.
    if (this.queue[0]?.id === event.operationId) return
    if (!this.initialized || this.running || this.queue.length || event.revision !== this.revision + 1
      || event.operationCount < 1 || event.operationCount > 100) {
      this.needsSync = true; void this.pump(); return
    }
    const batch = this.batches.get(event.operationId) ?? { revision: event.revision, count: event.operationCount, operations: new Map<number, Operation>() }
    batch.operations.set(event.operationIndex, event.operation)
    this.batches.set(event.operationId, batch)
    if (batch.operations.size !== batch.count) return
    const elements = new Map(this.base.elements.map(e => [e.id, e]))
    for (let i = 0; i < batch.count; i++) {
      const op = batch.operations.get(i)
      if (!op) { this.needsSync = true; break }
      if (op.type === 'create') {
        const after = decode(op.element); elements.set(after.id, after)
      } else if (op.type === 'delete') elements.delete(op.elementId)
      else {
        const before = elements.get(op.elementId)
        if (!before) { this.needsSync = true; break }
        elements.set(op.elementId, { ...before, ...op.changes })
      }
    }
    this.batches.delete(event.operationId)
    if (this.needsSync) { void this.pump(); return }
    this.base = { version: 1, elements: [...elements.values()] }
    this.visible = this.base; this.revision = batch.revision
    this.onDocument(this.visible, false)
  }
  private setState(state: ConnectionState) { this.state = state; this.publish() }
  private beforeUnload = (event: BeforeUnloadEvent) => {
    if (this.queue.length) { event.preventDefault(); event.returnValue = '' }
  }
  start() { this.stopped = false; window.addEventListener('beforeunload', this.beforeUnload); this.socket.connect() }
  stop() { this.stopped = true; window.removeEventListener('beforeunload', this.beforeUnload); this.socket.removeAllListeners(); this.socket.disconnect() }
  private revoke() { this.joined = false; this.setState('revoked'); this.socket.disconnect(); this.onRevoked() }
  private persist() {
    if (this.invalidRecovery) return
    try { if (this.queue.length) sessionStorage.setItem(this.key, JSON.stringify(this.queue)); else sessionStorage.removeItem(this.key) }
    catch { this.conflict = true; this.setState('conflict') }
  }
  private async emit<T>(event: string, data: unknown): Promise<T> {
    const ack = await this.socket.timeout(15000).emitWithAck(event, data) as Ack<T>
    if (!ack.ok) throw new ApiFailure(409, ack.error.code, ack.error.message)
    return ack.data
  }
  private async connect() {
    try {
      const joined = await this.emit<{ role: BoardRole }>('board:join', { boardId: this.boardId })
      if (this.stopped) return
      this.setRole(joined.role); this.joined = true; await this.pump()
    } catch (e) {
      if (e instanceof ApiFailure && ['NOT_FOUND', 'FORBIDDEN', 'NOT_JOINED'].includes(e.code)) this.revoke()
      else this.setState('offline')
    }
  }
  private async sync() {
    this.needsSync = false
    this.batches.clear()
    const result = await this.emit<Snapshot>('board:sync:request', { boardId: this.boardId, pendingOperationIds: this.queue.slice(0, 100).map(p => p.id) })
    this.revision = result.revision
    this.base = { version: 1, elements: result.elements.map(decode) }
    const committed = new Set(result.operations.filter(o => o.status === 'committed').map(o => o.operationId))
    this.queue = this.queue.filter(p => !committed.has(p.id))
    let projected = this.base
    this.conflict = this.invalidRecovery || (this.role === 'viewer' && this.queue.length > 0)
    for (const pending of this.queue) {
      const current = new Map(projected.elements.map(e => [e.id, e]))
      if (pending.changes.some(c => !equal(current.get(c.id), c.before))) { this.conflict = true; break }
      pending.revision = undefined
      projected = project(projected, pending.changes)
    }
    this.visible = this.conflict ? this.base : projected
    this.persist()
    this.onDocument(this.visible, !this.initialized); this.initialized = true
    await this.emit('board:sync:ack', { boardId: this.boardId, revision: this.revision })
    this.setState(this.conflict ? 'conflict' : this.queue.length ? 'saving' : 'connected')
  }
  private initialized = false
  private async pump() {
    if (this.running || !this.joined || !this.socket.connected || this.stopped) return
    this.running = true
    let staleRetries = 0
    try {
      while (this.joined && this.socket.connected && !this.stopped) {
        if (this.needsSync) { await this.sync(); if (this.conflict) break; continue }
        if (this.conflict || !this.queue.length) break
        const pending = this.queue[0]
        pending.revision ??= this.revision; this.persist()
        try {
          const result = await this.emit<{ revision: number; duplicate: boolean }>('element:batch-update', { boardId: this.boardId, type: 'bulk', operationId: pending.id,
            revision: pending.revision, operations: pending.operations })
          staleRetries = 0
          if (!this.needsSync && !result.duplicate && result.revision === this.revision + 1) {
            const normalized = pending.changes.map(c => ({ ...c, after: c.after ? decode({ id: c.id, data: wire(c.after) }) : undefined }))
            this.base = project(this.base, normalized)
            this.revision = result.revision
            this.queue.shift(); this.persist()
            if (!this.queue.length && !this.conflict) this.setState('connected')
          } else this.needsSync = true
        } catch (e) {
          if (e instanceof ApiFailure) {
            this.needsSync = true; await this.sync()
            if (this.queue[0] !== pending) continue
            // A stale revision can be retried when the snapshot confirms that
            // none of this operation's targets changed.
            if (e.code === 'CONFLICT' && !this.conflict && ++staleRetries <= 3) continue
            this.conflict = true; this.setState('conflict'); break
          }
          this.needsSync = true; this.setState('offline'); break
        }
      }
    } catch (e) {
      if (e instanceof ApiFailure && ['NOT_FOUND', 'FORBIDDEN', 'NOT_JOINED'].includes(e.code)) this.revoke()
      else { this.needsSync = true; this.setState('offline') }
    } finally { this.running = false }
  }
  document() { return this.visible }
  terminate() { return this.emit('board:terminate', { boardId: this.boardId }) }
  canApplyRecovery() { return !this.invalidRecovery && this.role !== 'viewer' }
  enqueue(doc: Document, before = this.visible) {
    if (!this.initialized || this.conflict || this.role === 'viewer' || this.state === 'revoked') return false
    const changes = changesBetween(before, doc)
    if (!changes.length) return true
    let part: Change[] = []
    const flush = () => {
      if (part.length) this.queue.push({ id: crypto.randomUUID(), changes: part, operations: operations(part) })
      part = []
    }
    for (const change of changes) {
      const candidate = [...part, change]
      if (part.length && (candidate.length > 100 || new TextEncoder().encode(JSON.stringify(operations(candidate))).length > 450 * 1024)) flush()
      part.push(change)
    }
    flush()
    const current = new Map(this.visible.elements.map(e => [e.id, e]))
    const collided = changes.some(c => !equal(current.get(c.id), c.before))
    this.visible = project(this.visible, changes.map(c => ({ ...c, after: c.after ? decode({ id: c.id, data: wire(c.after) }) : undefined })))
    this.persist()
    if (collided || this.conflict) { this.conflict = true; this.setState('conflict'); this.needsSync = true; void this.pump() }
    else { if (this.socket.connected) this.setState('saving'); void this.pump() }
    return true
  }
  cursor(x: number, y: number) {
    if (!this.joined || !this.socket.connected || Date.now() - this.lastCursor < 120) return
    this.lastCursor = Date.now(); this.socket.emit('cursor:move', { boardId: this.boardId, x, y }, () => {})
  }
  resolve(discard: boolean) {
    if (!discard && !this.canApplyRecovery()) return
    if (this.invalidRecovery && !discard) return
    if (this.invalidRecovery && discard) { sessionStorage.removeItem(this.key); this.invalidRecovery = false }
    if (discard) this.queue = []
    else {
      let doc = this.base
      for (const pending of this.queue) {
        const map = new Map(doc.elements.map(e => [e.id, e]))
        pending.changes = pending.changes.map(c => ({ ...c, before: map.get(c.id) }))
        pending.operations = operations(pending.changes); pending.id = crypto.randomUUID(); pending.revision = undefined
        doc = project(doc, pending.changes)
      }
    }
    this.conflict = false; this.persist(); this.needsSync = true; void this.pump()
  }
}
