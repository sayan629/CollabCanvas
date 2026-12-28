import 'dotenv/config'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import mongoose from 'mongoose'
import request from 'supertest'
import { loadConfig } from '../src/config.js'
import { createApp } from '../src/app.js'
import { User } from '../src/user.js'
import { Board, BoardElement, BoardJoinSession, Invitation, MutationReceipt } from '../src/boardModels.js'

test('live Atlas board permissions, transactions, invitations and persistence', {
  skip: process.env.RUN_LIVE_MONGO !== '1', timeout: 300000,
}, async () => {
  const config = { ...loadConfig(), NODE_ENV: 'test' as const }
  const dbName = 'ccverify_' + randomUUID().replaceAll('-', '').slice(0, 24)
  const connect = () => mongoose.connect(config.MONGODB_URI, {
    dbName, serverSelectionTimeoutMS: 8000, socketTimeoutMS: 20000,
  })
  const app = createApp(config)
  const origin = config.CLIENT_ORIGIN
  const api = '/api/v1'
  type Identity = { id: string; cookie: string }
  const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, user?: Identity, body?: object) => {
    const req = request(app)[method](path).set('Origin', origin)
    if (user) req.set('Cookie', user.cookie)
    return body ? req.send(body) : req
  }
  async function register(name: string): Promise<Identity> {
    const res = await call('post', '/api/auth/register', undefined, { name, email: name + '@example.com', password: 'Canvas123' })
    assert.equal(res.status, 201)
    const cookie = res.headers['set-cookie'][0].split(';')[0]
    return { id: res.body.user.id, cookie }
  }
  const shape = { type: 'shape', shape: 'rectangle', x: 10, y: 20, w: 80, h: 40,
    stroke: '#111418', fill: '#B7F3D0', width: 3, fontSize: 24, opacity: 1, rotation: 0 }
  try {
    await connect()
    await Promise.all([User.init(), Board.init(), BoardElement.init(), BoardJoinSession.init(), Invitation.init(), MutationReceipt.init()])
    const owner = await register('owner'), editor = await register('editor')
    const viewer = await register('viewer'), outsider = await register('outsider')
    const created = await call('post', api + '/boards', owner, { title: 'Planning', description: 'Roadmap', background: 'paper' })
    assert.equal(created.status, 201)
    const id = created.body.board.id as string, path = api + '/boards/' + id
    assert.equal(created.body.board.ownerId, owner.id)
    assert.equal((await call('get', path)).status, 401)
    assert.equal((await call('get', path, outsider)).status, 404)
    assert.equal((await call('get', api + '/boards/invalid', owner)).status, 400)
    assert.equal((await call('patch', path, owner, { ownerId: outsider.id })).status, 400)
    assert.equal((await call('get', api + '/boards?q=Plan&scope=owned&limit=1', owner)).body.total, 1)
    assert.equal((await call('get', api + '/boards', outsider)).body.total, 0)
    assert.equal((await call('get', api + '/boards?limit=101', owner)).status, 400)
    async function invite(role: 'editor' | 'viewer') {
      const res = await call('post', path + '/invitations', owner, { role })
      assert.equal(res.status, 201)
      return res.body.invitation as { id: string; token: string }
    }
    const editInvite = await invite('editor'), viewInvite = await invite('viewer')
    const stored = await Invitation.findById(editInvite.id).select('+tokenHash')
    assert.ok(stored && stored.tokenHash !== editInvite.token)
    const preview = await call('get', api + '/invitations/' + editInvite.token, editor)
    assert.equal(preview.status, 200)
    assert.equal(preview.body.invitation.boardId, id)
    assert.equal(preview.body.invitation.currentRole, null)
    assert.equal((await call('post', api + '/invitations/' + editInvite.token + '/accept', editor, {})).status, 200)
    const existing = await call('get', api + '/invitations/' + editInvite.token, editor)
    assert.equal(existing.body.invitation.currentRole, 'editor')
    assert.equal((await call('post', api + '/invitations/' + editInvite.token + '/accept', editor, {})).status, 409)
    assert.equal((await call('post', api + '/invitations/' + viewInvite.token + '/accept', viewer, {})).status, 200)
    assert.equal((await call('get', path, editor)).body.board.role, 'editor')
    assert.equal((await call('get', path, viewer)).body.board.role, 'viewer')
    assert.equal((await call('get', api + '/boards?scope=shared', editor)).body.total, 1)
    assert.equal((await call('patch', path, editor, { title: 'Denied' })).status, 403)
    assert.equal((await call('delete', path, viewer)).status, 403)
    assert.equal((await call('post', path + '/invitations', editor, { role: 'editor' })).status, 403)
    assert.equal((await call('patch', path + '/members/' + editor.id, editor, { role: 'viewer' })).status, 403)
    const snapshot = await call('get', path + '/elements', viewer)
    const revision = snapshot.body.revision as number
    const operation = { operationId: randomUUID(), revision, element: { id: 'shape-1', data: shape } }
    assert.equal((await call('post', path + '/elements', viewer, operation)).status, 403)
    assert.equal((await call('post', path + '/elements', editor, operation)).status, 201)
    const duplicate = await call('post', path + '/elements', editor, operation)
    assert.equal(duplicate.status, 201)
    assert.equal(duplicate.body.duplicate, true)
    assert.equal((await call('post', path + '/elements', viewer, operation)).status, 403)
    assert.equal((await call('post', path + '/elements', editor, { ...operation, element: { id: 'other', data: shape } })).status, 409)
    assert.equal((await call('post', path + '/elements', editor, { ...operation, operationId: randomUUID() })).status, 409)
    let current = (await call('get', path + '/elements', owner)).body.revision as number
    assert.equal((await call('post', path + '/elements', editor, {
      ...operation, revision: current, element: { id: 'other', data: shape },
    })).status, 409)
    const afterReuse = (await call('get', path + '/elements', owner)).body
    assert.equal(afterReuse.revision, current)
    assert.equal(afterReuse.elements.length, 1)
    assert.equal((await call('patch', path + '/elements/shape-1', editor, {
      operationId: randomUUID(), revision: current, changes: { x: 55 },
    })).status, 200)
    current = (await call('get', path + '/elements', owner)).body.revision as number
    const failedBulk = await call('post', path + '/elements/bulk', owner, {
      operationId: randomUUID(), revision: current, operations: [
        { type: 'create', element: { id: 'shape-2', data: shape } },
        { type: 'delete', elementId: 'missing' },
      ],
    })
    assert.equal(failedBulk.status, 404)
    assert.equal((await call('get', path + '/elements', owner)).body.elements.length, 1)
    assert.equal((await call('post', path + '/elements/bulk', owner, {
      operationId: randomUUID(), revision: current, operations: [{ type: 'create', element: { id: 'shape-2', data: shape } }],
    })).status, 200)
    current = (await call('get', path + '/elements', owner)).body.revision as number
    const concurrent = await Promise.all([40, 60].map(x => call('patch', path + '/elements/shape-2', owner, {
      operationId: randomUUID(), revision: current, changes: { x },
    })))
    assert.deepEqual(concurrent.map(res => res.status).sort(), [200, 409])
    const copy = await call('post', path + '/duplicate', editor, {})
    assert.equal(copy.status, 201)
    assert.equal(copy.body.board.ownerId, editor.id)
    assert.equal((await call('get', api + '/boards/' + copy.body.board.id + '/elements', editor)).body.elements.length, 2)
    assert.equal((await call('post', path + '/duplicate', viewer, {})).status, 403)
    const revoked = await invite('viewer'), expired = await invite('editor')
    assert.equal((await call('delete', path + '/invitations/' + revoked.id, owner)).status, 200)
    await Invitation.updateOne({ _id: expired.id }, { $set: { expiresAt: new Date(0) } })
    assert.equal((await call('post', api + '/invitations/' + revoked.token + '/accept', outsider, {})).status, 404)
    assert.equal((await call('post', api + '/invitations/' + expired.token + '/accept', outsider, {})).status, 404)
    assert.equal((await call('patch', path + '/members/' + viewer.id, owner, { role: 'editor' })).status, 200)
    assert.equal((await call('get', path, viewer)).body.board.role, 'editor')
    assert.equal((await call('delete', path + '/members/' + editor.id, owner)).status, 200)
    assert.equal((await call('get', path, editor)).status, 404)
    await mongoose.disconnect()
    await connect()
    const restored = await call('get', path + '/elements', owner)
    assert.equal(restored.status, 200)
    assert.equal(restored.body.elements[0].data.x, 55)
    const uri = new URL(config.MONGODB_URI)
    if (uri.protocol === 'mongodb:' && !uri.searchParams.has('authSource'))
      uri.searchParams.set('authSource', decodeURIComponent(uri.pathname.slice(1)) || 'admin')
    uri.pathname = '/' + dbName
    async function readFromRestartedBackend() {
      const listener = createServer().listen(0, '127.0.0.1')
      await once(listener, 'listening')
      const address = listener.address()
      assert.ok(address && typeof address !== 'string')
      const port = address.port
      await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()))
      const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
        env: { ...process.env, MONGODB_URI: uri.toString(), PORT: String(port), NODE_ENV: 'test' }, stdio: ['ignore', 'ignore', 'pipe'],
      })
      let startupDiagnostic = ''
      child.stderr?.on('data', (chunk: Buffer) => {
        const match = /Backend startup failed \([A-Za-z]+\)/.exec(chunk.toString())
        if (match) startupDiagnostic = match[0]
      })
      try {
        const base = 'http://127.0.0.1:' + port
        for (let i = 0; i < 400; i++) {
          if (child.exitCode !== null || child.signalCode !== null) throw new Error('Backend exited during startup. ' + startupDiagnostic)
          try {
            if ((await fetch(base + '/api/health')).ok) {
              const response = await fetch(base + path + '/elements', { headers: { Cookie: owner.cookie } })
              assert.equal(response.status, 200)
              const data = await response.json() as { elements: { data: { x: number } }[] }
              assert.equal(data.elements[0].data.x, 55)
              return
            }
          } catch (error) { if (error instanceof assert.AssertionError) throw error }
          await delay(200)
        }
        throw new Error('Backend startup timed out')
      } finally {
        if (child.exitCode === null && child.signalCode === null) {
          const exited = once(child, 'exit')
          child.kill()
          await exited
        }
      }
    }
    await readFromRestartedBackend()
    await readFromRestartedBackend()
    current = restored.body.revision as number
    assert.equal((await call('delete', path + '/elements/shape-1', owner, { operationId: randomUUID(), revision: current })).status, 200)
    assert.equal((await call('patch', path, owner, { title: 'Renamed' })).status, 200)
    assert.equal((await call('delete', path, owner)).status, 200)
    assert.equal((await call('get', path, owner)).status, 404)
    assert.equal(await BoardElement.countDocuments({ boardId: id }), 0)
    assert.equal(await Invitation.countDocuments({ boardId: id }), 0)
    assert.equal(await MutationReceipt.countDocuments({ boardId: id }), 0)
    const codeBoard = await call('post', api + '/boards', owner, { title: 'Code session' })
    const codePath = api + '/boards/' + codeBoard.body.board.id
    const codeResponse = await call('post', codePath + '/join-code', owner, {})
    assert.match(codeResponse.body.code, /^\d{4}$/)
    assert.equal((await call('post', codePath + '/join-code', outsider, {})).status, 404)
    const joined = await call('post', api + '/join/code', outsider, { code: codeResponse.body.code })
    assert.equal(joined.body.board.role, 'editor')
    const rotated = await call('post', codePath + '/join-code', owner, { rotate: true })
    assert.notEqual(rotated.body.code, codeResponse.body.code)
    assert.equal((await call('get', codePath, outsider)).status, 404)
    assert.equal((await call('post', api + '/join/code', outsider, { code: codeResponse.body.code })).status, 404)
    assert.equal((await call('post', api + '/join/code', outsider, { code: rotated.body.code })).status, 200)
    const { boardService } = await import('../src/boardService.js')
    await boardService.endJoinSessionLocked(codeBoard.body.board.id)
    assert.equal((await call('get', codePath, outsider)).status, 404)
  } finally {
    try {
      if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase()
    } finally { await mongoose.disconnect() }
  }
})
