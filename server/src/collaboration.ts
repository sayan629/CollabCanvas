import type { Server as HttpServer } from 'node:http'
import { Server, type Socket } from 'socket.io'
import { parseCookie } from 'cookie'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import type { Config } from './config.js'
import { accounts, type Accounts } from './user.js'
import { ApiError, verifySession, onSessionEnded, sessionFingerprint } from './http.js'
import { boardService } from './boardService.js'
import { onBoardEvent, withBoardLock, type BoardEvent } from './boardEvents.js'
import { objectId, keyId, mutationHeader, elementCreate, elementChanges, bulkMutation } from './boardValidation.js'
import type { Role } from './boardModels.js'
import { markMutation } from './mutationTiming.js'

const board = z.strictObject({ boardId: objectId })
const header = { boardId: objectId, ...mutationHeader }
const create = z.strictObject({ ...header, type: z.literal('create'), element: elementCreate })
const update = z.strictObject({ ...header, type: z.literal('update'), elementId: keyId, changes: elementChanges })
const remove = z.strictObject({ ...header, type: z.literal('delete'), elementId: keyId })
const bulk = z.strictObject({ boardId: objectId, type: z.literal('bulk'), ...bulkMutation.shape })
const cursor = z.strictObject({ boardId: objectId, x: z.number().finite().min(-1000000).max(1000000), y: z.number().finite().min(-1000000).max(1000000) })
const activity = z.strictObject({ boardId: objectId, presence: z.enum(['online', 'idle']) })
const sync = z.strictObject({ boardId: objectId, pendingOperationIds: z.array(keyId).max(100).refine(ids => new Set(ids).size === ids.length).default([]) })
const syncAck = z.strictObject({ boardId: objectId, revision: z.number().int().nonnegative() })
type Presence = 'online' | 'idle'
type Connection = { socket: Socket; userId: string; name: string; role: Role; presence: Presence; lastCursor: number; expiresAt: number; expiryTimer?: NodeJS.Timeout }
type Participant = { userId: string; name: string; role: Role; presence: Presence }
type Room = Map<string, Connection>
type Ack = (value: { ok: true; data: unknown } | { ok: false; error: { code: string; message: string } }) => void
const roomName = (id: string) => 'board:' + id
const denied = () => new ApiError(403, 'NOT_JOINED', 'Join the board before using collaboration events.')
const invalid = () => new ApiError(400, 'INVALID_PAYLOAD', 'Invalid collaboration payload.')

function failure(error: unknown) {
  if (error instanceof ApiError) return { code: error.code, message: error.message }
  if (error instanceof z.ZodError) return { code: 'INVALID_PAYLOAD', message: 'Invalid collaboration payload.' }
  console.error('Collaboration request failed.')
  return { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }
}

export function attachCollaboration(server: HttpServer, config: Config, repo: Accounts = accounts) {
  const attempts = new Map<string, { start: number; count: number }>()
  const io = new Server(server, {
    cors: { origin: config.CLIENT_ORIGIN, credentials: true },
    allowRequest: (req, done) => {
      const origin = req.headers.origin
      const sameOrigin = !origin && req.headers['sec-fetch-site'] === 'same-origin'
        && req.headers.host === new URL(config.CLIENT_ORIGIN).host
      if (origin !== config.CLIENT_ORIGIN && !sameOrigin) { done(null, false); return }
      const now = Date.now(), address = req.socket.remoteAddress ?? 'unknown'
      if (attempts.size >= 10000) {
        for (const [key, value] of attempts) if (now - value.start >= 60000) attempts.delete(key)
      }
      const window = attempts.get(address)
      if (!window && attempts.size >= 10000) { done(null, false); return }
      if (!window || now - window.start >= 60000) attempts.set(address, { start: now, count: 1 })
      else if (++window.count > 60) { done(null, false); return }
      done(null, true)
    },
    maxHttpBufferSize: 1024 * 1024,
  })
  const rooms = new Map<string, Room>()
  function participants(room: Room): Participant[] {
    const users = new Map<string, Participant>()
    for (const c of room.values()) {
      if (!c.socket.connected || c.expiresAt <= Date.now()) continue
      const existing = users.get(c.userId)
      if (!existing) users.set(c.userId, { userId: c.userId, name: c.name, role: c.role, presence: c.presence })
      else if (c.presence === 'online') existing.presence = 'online'
    }
    return [...users.values()]
  }
  function broadcast(id: string, event: string, payload: unknown, exceptUser?: string) {
    for (const c of rooms.get(id)?.values() ?? []) {
      if (c.userId !== exceptUser && c.socket.connected && c.expiresAt > Date.now()) c.socket.emit(event, payload)
    }
  }
  function publishUsers(id: string) {
    broadcast(id, 'users:updated', { boardId: id, users: participants(rooms.get(id) ?? new Map()) })
  }
  function removeConnection(id: string, socketId: string, reason: string) {
    const room = rooms.get(id)
    const connection = room?.get(socketId)
    if (!room || !connection) return
    if (connection.expiryTimer) clearTimeout(connection.expiryTimer)
    room.delete(socketId)
    void connection.socket.leave(roomName(id))
    if (!room.size) rooms.delete(id)
    if (![...room.values()].some(c => c.userId === connection.userId)) {
      broadcast(id, 'user:left', { boardId: id, userId: connection.userId, reason })
    }
    publishUsers(id)
  }
  function handleBoardEvent(event: BoardEvent) {
    const id = event.boardId
    if (event.type === 'mutation') {
      markMutation(event.operationId, 'broadcastStart')
      event.operations.forEach((operation, operationIndex) => {
        const name = operation.type === 'create' ? 'element:created' : operation.type === 'update' ? 'element:updated' : 'element:deleted'
        broadcast(id, name, {
          boardId: id, actorId: event.actorId, operationId: event.operationId, revision: event.revision,
          operation, operationIndex, operationCount: event.operations.length,
        })
      })
      markMutation(event.operationId, 'broadcastDone')
      return
    }
    if (event.type === 'deleted' || (event.type === 'member' && !event.role)) {
      for (const [socketId, c] of [...(rooms.get(id)?.entries() ?? [])]) {
        if (event.type === 'deleted' || c.userId === event.userId) {
          if (c.socket.connected) c.socket.emit('board:sync:required', { boardId: id, reason: 'access-revoked' })
          removeConnection(id, socketId, 'access-revoked')
        }
      }
    } else if (event.type === 'member' && event.role) {
      for (const c of rooms.get(id)?.values() ?? []) if (c.userId === event.userId) c.role = event.role
      publishUsers(id)
    }
    broadcast(id, 'board:sync:required', { boardId: id, reason: 'board-changed' })
  }
  const unsubscribe = onBoardEvent(handleBoardEvent)
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookie(socket.request.headers.cookie ?? '')
      const supplied: unknown = socket.handshake.auth?.token
      const token: unknown = supplied === undefined ? cookies.collabcanvas_session : supplied
      const id = verifySession(token, config)
      const user = await repo.byId(id)
      if (!user || typeof token !== 'string') throw new Error()
      const claims = jwt.decode(token)
      if (!claims || typeof claims === 'string' || !claims.exp) throw new Error()
      socket.data.identity = { id: user.id, name: user.name }
      socket.data.token = token
      socket.data.expiresAt = claims.exp * 1000
      next()
    } catch {
      const error = new Error('A valid session is required.') as Error & { data?: unknown }
      error.data = { code: 'UNAUTHENTICATED', message: error.message }
      next(error)
    }
  })
  io.on('connection', socket => {
    const identity = socket.data.identity as { id: string; name: string }
    const expiresAt = socket.data.expiresAt as number
    const token = socket.data.token as string
    delete socket.data.token
    const fingerprint = sessionFingerprint(token)
    const stopOnLogout = onSessionEnded(ended => { if (ended === fingerprint) socket.disconnect(true) })
    const joined = new Set<string>()
    let windowStart = Date.now(), count = 0
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, expiresAt - Date.now()))
    expiry.unref()
    socket.emit('connection:status', { status: 'connected' })
    function requireJoined(id: string) {
      const connection = rooms.get(id)?.get(socket.id)
      if (!joined.has(id) || !connection || connection.expiresAt <= Date.now() || !socket.connected) throw denied()
    }
    function listen(name: string, handler: (payload: unknown) => Promise<unknown>) {
      socket.on(name, (payload: unknown, ack?: Ack) => {
        const operationId = (payload as { operationId?: string } | null)?.operationId
        markMutation(operationId, 'handlerStart')
        void (async () => {
          try {
            verifySession(token, config)
            if (Date.now() - windowStart >= 10000) { windowStart = Date.now(); count = 0 }
            if (++count > 250) throw new ApiError(429, 'RATE_LIMITED', 'Too many collaboration events.')
            if (Buffer.byteLength(JSON.stringify(payload ?? null)) > 512 * 1024) throw invalid()
            const data = await handler(payload)
            markMutation(operationId, 'ackSent')
            if (typeof ack === 'function') ack({ ok: true, data })
          } catch (error) {
            const detail = failure(error)
            if (error instanceof ApiError && error.code === 'CONFLICT' && socket.connected) {
              const id = (payload as { boardId?: unknown } | null)?.boardId
              if (typeof id === 'string' && joined.has(id.toLowerCase()))
                socket.emit('board:sync:required', { boardId: id.toLowerCase(), reason: 'conflict' })
            }
            if (typeof ack === 'function') ack({ ok: false, error: detail })
            else if (socket.connected) socket.emit('error', detail)
          }
        })()
      })
    }
    listen('board:join', async payload => {
      const { boardId } = board.parse(payload)
      return withBoardLock(boardId, async () => {
        const info = await boardService.get(boardId, identity.id)
        if (!socket.connected) throw denied()
        const room = rooms.get(boardId) ?? new Map<string, Connection>()
        if (room.has(socket.id)) return { boardId, role: info.role }
        const alreadyPresent = [...room.values()].some(c => c.userId === identity.id)
        await socket.join(roomName(boardId))
        if (!socket.connected) throw denied()
        const accessExpiry = info.accessExpiresAt ? new Date(info.accessExpiresAt).getTime() : expiresAt
        const connection: Connection = { socket, userId: identity.id, name: identity.name, role: info.role, presence: 'online', lastCursor: 0, expiresAt: Math.min(expiresAt, accessExpiry) }
        if (info.accessExpiresAt) {
          connection.expiryTimer = setTimeout(() => {
            void withBoardLock(boardId, async () => {
              if (socket.connected) socket.emit('board:sync:required', { boardId, reason: 'access-revoked' })
              removeConnection(boardId, socket.id, 'session-expired')
            })
          }, Math.max(0, accessExpiry - Date.now()))
          connection.expiryTimer.unref()
        }
        room.set(socket.id, connection)
        rooms.set(boardId, room)
        joined.add(boardId)
        if (!alreadyPresent) broadcast(boardId, 'user:joined', { boardId, user: { userId: identity.id, name: identity.name, role: info.role, presence: 'online' } }, identity.id)
        publishUsers(boardId)
        return { boardId, role: info.role }
      })
    })
    listen('board:leave', async payload => {
      const { boardId } = board.parse(payload)
      return withBoardLock(boardId, async () => {
        joined.delete(boardId)
        removeConnection(boardId, socket.id, 'left')
        return { boardId }
      })
    })
    listen('board:terminate', async payload => {
      const { boardId } = board.parse(payload)
      requireJoined(boardId)
      return withBoardLock(boardId, async () => {
        requireJoined(boardId)
        const info = await boardService.get(boardId, identity.id)
        if (info.role !== 'owner') throw new ApiError(403, 'FORBIDDEN', 'Only the creator can end this session.')
        broadcast(boardId, 'board:terminated', { boardId })
        await boardService.endJoinSessionLocked(boardId)
        for (const socketId of [...(rooms.get(boardId)?.keys() ?? [])]) removeConnection(boardId, socketId, 'session-ended')
        return { boardId }
      })
    })
    listen('cursor:move', async payload => {
      const data = cursor.parse(payload)
      requireJoined(data.boardId)
      return withBoardLock(data.boardId, async () => {
        requireJoined(data.boardId)
        const c = rooms.get(data.boardId)!.get(socket.id)!
        if (Date.now() - c.lastCursor < 100) return { throttled: true }
        // Membership changes and revocation share this lock and update the room.
        // Cursor traffic does not need a database round trip for each movement.
        c.lastCursor = Date.now()
        broadcast(data.boardId, 'cursor:updated', { boardId: data.boardId, userId: identity.id, x: data.x, y: data.y }, identity.id)
        return { throttled: false }
      })
    })
    listen('user:activity', async payload => {
      const data = activity.parse(payload)
      requireJoined(data.boardId)
      return withBoardLock(data.boardId, async () => {
        requireJoined(data.boardId)
        rooms.get(data.boardId)!.get(socket.id)!.presence = data.presence
        publishUsers(data.boardId)
        return { presence: data.presence }
      })
    })
    listen('board:sync:request', async payload => {
      const data = sync.parse(payload)
      requireJoined(data.boardId)
      return withBoardLock(data.boardId, async () => {
        requireJoined(data.boardId)
        const snapshot = await boardService.recover(data.boardId, identity.id, data.pendingOperationIds)
        socket.emit('board:sync:response', { boardId: data.boardId, ...snapshot })
        return { boardId: data.boardId, ...snapshot }
      })
    })
    listen('board:sync:ack', async payload => {
      const data = syncAck.parse(payload)
      requireJoined(data.boardId)
      return withBoardLock(data.boardId, async () => {
        requireJoined(data.boardId)
        const info = await boardService.get(data.boardId, identity.id)
        if (data.revision > info.revision) throw new ApiError(409, 'CONFLICT', 'Request a fresh board snapshot.')
        return { revision: info.revision }
      })
    })
    listen('element:create', async payload => {
      const data = create.parse(payload)
      requireJoined(data.boardId)
      return boardService.mutate(data.boardId, identity.id, { operationId: data.operationId, revision: data.revision, operations: [{ type: 'create', element: data.element }] }, () => requireJoined(data.boardId))
    })
    listen('element:update', async payload => {
      const data = update.parse(payload)
      requireJoined(data.boardId)
      return boardService.mutate(data.boardId, identity.id, { operationId: data.operationId, revision: data.revision, operations: [{ type: 'update', elementId: data.elementId, changes: data.changes }] }, () => requireJoined(data.boardId))
    })
    listen('element:delete', async payload => {
      const data = remove.parse(payload)
      requireJoined(data.boardId)
      return boardService.mutate(data.boardId, identity.id, { operationId: data.operationId, revision: data.revision, operations: [{ type: 'delete', elementId: data.elementId }] }, () => requireJoined(data.boardId))
    })
    listen('element:batch-update', async payload => {
      const data = bulk.parse(payload)
      requireJoined(data.boardId)
      return boardService.mutate(data.boardId, identity.id, { operationId: data.operationId, revision: data.revision, operations: data.operations }, () => requireJoined(data.boardId))
    })
    socket.on('disconnect', () => {
      clearTimeout(expiry)
      stopOnLogout()
      for (const id of joined) void withBoardLock(id, async () => { removeConnection(id, socket.id, 'disconnected') })
      joined.clear()
    })
  })
  return { io, dispose: unsubscribe }
}
