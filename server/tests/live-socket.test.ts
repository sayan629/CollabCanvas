import 'dotenv/config'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import mongoose from 'mongoose'
import request from 'supertest'
import type { Socket as ClientSocket } from 'socket.io-client'
import { loadConfig } from '../src/config.js'
import { createApp } from '../src/app.js'
import { attachCollaboration } from '../src/collaboration.js'
import { User } from '../src/user.js'
import { Board, BoardElement, BoardJoinSession, Invitation, MutationReceipt } from '../src/boardModels.js'
import { connect, openSocket, send, type Reply } from './socketHelpers.js'

function success<T>(reply: Reply<T>): T {
  assert.equal(reply.ok, true)
  if (!reply.ok) throw new Error(reply.error.code)
  return reply.data
}
function rejected(reply: Reply, code: string) {
  assert.equal(reply.ok, false)
  if (reply.ok) throw new Error('Expected rejection')
  assert.equal(reply.error.code, code)
}
test('live Atlas Socket.IO collaboration, recovery and revocation', {
  skip: process.env.RUN_LIVE_MONGO !== '1', timeout: 180000,
}, async () => {
  const config = { ...loadConfig(), NODE_ENV: 'test' as const }
  const dbName = 'ccverify_' + randomUUID().replaceAll('-', '').slice(0, 24)
  const sockets: ClientSocket[] = []
  let collaboration: ReturnType<typeof attachCollaboration> | undefined
  try {
    await mongoose.connect(config.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 8000, socketTimeoutMS: 20000 })
    await Promise.all([User.init(), Board.init(), BoardElement.init(), BoardJoinSession.init(), Invitation.init(), MutationReceipt.init()])
    const app = createApp(config)
    const server = createServer(app)
    collaboration = attachCollaboration(server, config)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const url = 'http://127.0.0.1:' + address.port
    const post = (path: string, cookie: string, body: object) => request(app).post(path).set('Origin', config.CLIENT_ORIGIN).set('Cookie', cookie).send(body)
    async function register(name: string) {
      const response = await request(app).post('/api/auth/register').set('Origin', config.CLIENT_ORIGIN)
        .send({ name, email: name + '@example.com', password: 'Canvas123' })
      assert.equal(response.status, 201)
      return { id: response.body.user.id as string, cookie: response.headers['set-cookie'][0].split(';')[0] as string }
    }
    const owner = await register('owner'), editor = await register('editor')
    const viewer = await register('viewer'), stranger = await register('stranger')
    const created = await post('/api/v1/boards', owner.cookie, { title: 'Live board' })
    assert.equal(created.status, 201)
    const boardId = created.body.board.id as string
    const path = '/api/v1/boards/' + boardId
    for (const [user, role] of [[editor, 'editor'], [viewer, 'viewer']] as const) {
      const invite = await post(path + '/invitations', owner.cookie, { role })
      assert.equal(invite.status, 201)
      assert.equal((await post('/api/v1/invitations/' + invite.body.invitation.token + '/accept', user.cookie, {})).status, 200)
    }
    async function open(cookie: string) {
      const socket = openSocket(url, config.CLIENT_ORIGIN, cookie)
      sockets.push(socket)
      await connect(socket)
      return socket
    }
    const a = await open(owner.cookie), b = await open(editor.cookie), v = await open(viewer.cookie), outsider = await open(stranger.cookie)
    const joined: { user: { userId: string } }[] = [], left: { userId: string }[] = []
    const cursors: { userId: string; x: number; y: number }[] = [], changes: { operationId: string; revision: number }[] = []
    const required: { reason: string }[] = []
    a.on('user:joined', event => joined.push(event))
    a.on('user:left', event => left.push(event))
    a.on('cursor:updated', event => cursors.push(event))
    b.on('element:created', event => changes.push(event))
    b.on('board:sync:required', event => required.push(event))
    success(await send(a, 'board:join', { boardId }))
    success(await send(b, 'board:join', { boardId }))
    success(await send(v, 'board:join', { boardId }))
    success(await send(b, 'board:join', { boardId }))
    rejected(await send(outsider, 'board:join', { boardId }), 'NOT_FOUND')
    const secondEditor = await open(editor.cookie)
    success(await send(secondEditor, 'board:join', { boardId }))
    secondEditor.disconnect()
    await delay(100)
    assert.equal(joined.filter(e => e.user.userId === editor.id).length, 1)
    assert.equal(left.filter(e => e.userId === editor.id).length, 0)
    rejected(await send(b, 'cursor:move', { boardId, x: 2, y: 3, userId: owner.id }), 'INVALID_PAYLOAD')
    rejected(await send(b, 'cursor:move', { boardId, x: 2, y: 3, extra: 'x'.repeat(530000) }), 'INVALID_PAYLOAD')
    const moved = success(await send<{ throttled: boolean }>(b, 'cursor:move', { boardId, x: 12, y: 34 }))
    assert.equal(moved.throttled, false)
    const throttled = success(await send<{ throttled: boolean }>(b, 'cursor:move', { boardId, x: 13, y: 35 }))
    assert.equal(throttled.throttled, true)
    success(await send(b, 'user:activity', { boardId, presence: 'idle' }))
    await delay(100)
    assert.deepEqual(cursors.map(c => c.userId), [editor.id])
    const snapshot = success(await send<{ revision: number }>(a, 'board:sync:request', { boardId }))
    const data = { type: 'shape', shape: 'rectangle', x: 10, y: 20, w: 80, h: 40,
      stroke: '#111418', fill: '#B7F3D0', width: 3, fontSize: 24, opacity: 1, rotation: 0 }
    const operation = { boardId, type: 'create', operationId: randomUUID(), revision: snapshot.revision, element: { id: 'shape-1', data } }
    rejected(await send(v, 'element:create', operation), 'FORBIDDEN')
    rejected(await send(b, 'element:create', { ...operation, actorId: owner.id }), 'INVALID_PAYLOAD')
    rejected(await send(b, 'element:update', { boardId, type: 'update', operationId: randomUUID(), revision: snapshot.revision, elementId: '../bad', changes: { x: 1 } }), 'INVALID_PAYLOAD')
    const started = performance.now()
    const delivered = new Promise<number>(resolve => b.once('element:created', () => resolve(performance.now() - started)))
    const result = success(await send<{ revision: number; duplicate: boolean }>(a, 'element:create', operation))
    const deliveryMs = await delivered
    console.log('Atlas mutation to second client: ' + deliveryMs.toFixed(1) + ' ms (one sample)')
    assert.equal(result.duplicate, false)
    const duplicate = success(await send<{ duplicate: boolean }>(a, 'element:create', operation))
    assert.equal(duplicate.duplicate, true)
    rejected(await send(a, 'element:create', { ...operation, operationId: randomUUID(), revision: result.revision }), 'CONFLICT')
    await delay(100)
    assert.equal(changes.length, 1)
    assert.equal(changes[0].operationId, operation.operationId)
    const stale = { boardId, type: 'update', operationId: randomUUID(), revision: snapshot.revision, elementId: 'shape-1', changes: { x: 50 } }
    rejected(await send(b, 'element:update', stale), 'CONFLICT')
    const concurrent = await Promise.all([a, b].map(socket => send(socket, 'element:update', {
      ...stale, revision: result.revision, operationId: randomUUID(),
    })))
    assert.equal(concurrent.filter(r => r.ok).length, 1)
    assert.equal(concurrent.filter(r => !r.ok && r.error.code === 'CONFLICT').length, 1)
    success(await send(b, 'element:batch-update', {
      boardId, type: 'bulk', operationId: randomUUID(), revision: result.revision + 1,
      operations: [{ type: 'create', element: { id: 'shape-2', data } }, { type: 'delete', elementId: 'shape-1' }],
    }))
    b.disconnect()
    await delay(100)
    assert.ok(left.some(e => e.userId === editor.id))
    const reconnected = await open(editor.cookie)
    success(await send(reconnected, 'board:join', { boardId }))
    const recovered = success(await send<{ revision: number; elements: { id: string }[]; operations: { status: string }[] }>(
      reconnected, 'board:sync:request', { boardId, pendingOperationIds: [operation.operationId, randomUUID()] },
    ))
    assert.deepEqual(recovered.operations.map(op => op.status), ['unknown', 'unknown'])
    const ownerRecovery = success(await send<{ operations: { status: string }[] }>(a, 'board:sync:request', {
      boardId, pendingOperationIds: [operation.operationId],
    }))
    assert.equal(ownerRecovery.operations[0].status, 'committed')
    assert.deepEqual(recovered.elements.map(e => e.id), ['shape-2'])
    success(await send(reconnected, 'board:sync:ack', { boardId, revision: recovered.revision }))
    assert.equal((await request(app).patch(path + '/members/' + editor.id).set('Origin', config.CLIENT_ORIGIN)
      .set('Cookie', owner.cookie).send({ role: 'viewer' })).status, 200)
    rejected(await send(reconnected, 'element:delete', { boardId, type: 'delete', operationId: randomUUID(), revision: recovered.revision + 1, elementId: 'shape-2' }), 'FORBIDDEN')
    reconnected.on('board:sync:required', event => required.push(event))
    let afterRevocation = 0
    reconnected.on('element:deleted', () => afterRevocation++)
    assert.equal((await request(app).delete(path + '/members/' + editor.id).set('Origin', config.CLIENT_ORIGIN).set('Cookie', owner.cookie)).status, 200)
    await delay(100)
    assert.ok(required.some(e => e.reason === 'access-revoked'))
    rejected(await send(reconnected, 'board:join', { boardId }), 'NOT_FOUND')
    const final = success(await send<{ revision: number }>(a, 'board:sync:request', { boardId }))
    success(await send(a, 'element:delete', { boardId, type: 'delete', operationId: randomUUID(), revision: final.revision, elementId: 'shape-2' }))
    await delay(100)
    assert.equal(afterRevocation, 0)
    assert.equal((await request(app).delete(path).set('Origin', config.CLIENT_ORIGIN).set('Cookie', owner.cookie)).status, 200)
    rejected(await send(outsider, 'board:join', { boardId }), 'NOT_FOUND')
    rejected(await send(v, 'board:sync:request', { boardId }), 'NOT_JOINED')
    const codeBoard = await post('/api/v1/boards', owner.cookie, { title: 'Code collaboration' })
    const codeBoardId = codeBoard.body.board.id as string
    const codePath = '/api/v1/boards/' + codeBoardId + '/join-code'
    const code = await post(codePath, owner.cookie, {})
    assert.equal((await post('/api/v1/join/code', stranger.cookie, { code: code.body.code })).status, 200)
    success(await send(a, 'board:join', { boardId: codeBoardId }))
    success(await send(outsider, 'board:join', { boardId: codeBoardId }))
    const guestCursors: string[] = [], guestRevoked: string[] = []
    a.on('cursor:updated', event => guestCursors.push(event.userId))
    outsider.on('board:sync:required', event => guestRevoked.push(event.reason))
    success(await send(outsider, 'cursor:move', { boardId: codeBoardId, x: 10, y: 20 }))
    await delay(100)
    assert.ok(guestCursors.includes(stranger.id))
    const newCode = await post(codePath, owner.cookie, { rotate: true })
    await delay(100)
    assert.ok(guestRevoked.includes('access-revoked'))
    rejected(await send(outsider, 'board:join', { boardId: codeBoardId }), 'NOT_FOUND')
    assert.equal((await post('/api/v1/join/code', stranger.cookie, { code: newCode.body.code })).status, 200)
    success(await send(outsider, 'board:join', { boardId: codeBoardId }))
    success(await send(a, 'board:terminate', { boardId: codeBoardId }))
    assert.equal((await post('/api/v1/join/code', stranger.cookie, { code: newCode.body.code })).status, 404)
    const loggedOut = new Promise<void>(resolve => a.once('disconnect', () => resolve()))
    assert.equal((await post('/api/auth/logout', owner.cookie, {})).status, 200)
    await loggedOut
    assert.equal(a.connected, false)
    assert.equal(v.connected, true)
  } finally {
    sockets.forEach(socket => socket.disconnect())
    if (collaboration) {
      collaboration.dispose()
      await new Promise<void>(resolve => collaboration!.io.close(() => resolve()))
    }
    try {
      if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase()
    } finally { await mongoose.disconnect() }
  }
})
