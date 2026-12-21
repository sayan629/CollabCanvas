import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import { createApp } from '../src/app.js'
import type { Config } from '../src/config.js'
import type { Accounts, Account } from '../src/user.js'
import { boardRole, requireRole } from '../src/boardService.js'
import { ApiError } from '../src/http.js'
import { elementData } from '../src/boardValidation.js'

const config: Config = {
  NODE_ENV: 'test', PORT: 5000, CLIENT_ORIGIN: 'http://localhost:5173',
  MONGODB_URI: 'mongodb://localhost/test', JWT_SECRET: 'test-secret-'.repeat(5), JWT_EXPIRES_SECONDS: 3600,
}
const owner = '111111111111111111111111'
const editor = '222222222222222222222222'
const viewer = '333333333333333333333333'
const board = { ownerId: owner, members: [
  { userId: editor, role: 'editor' as const, joinedAt: new Date() },
  { userId: viewer, role: 'viewer' as const, joinedAt: new Date() },
] }
test('board roles deny unrelated users and restrict viewers', () => {
  assert.equal(boardRole(board, owner), 'owner')
  assert.equal(requireRole(board, editor, ['owner', 'editor']), 'editor')
  assert.equal(requireRole(board, viewer, ['viewer']), 'viewer')
  assert.throws(() => requireRole(board, viewer, ['owner', 'editor']), (e: unknown) => e instanceof ApiError && e.status === 403)
  assert.throws(() => requireRole(board, 'other', ['owner']), (e: unknown) => e instanceof ApiError && e.status === 404)
})
test('element geometry and type-specific data are validated', () => {
  const shape = { type: 'shape', shape: 'rectangle', x: 1, y: 2, w: 30, h: 40,
    stroke: '#111418', fill: '#B7F3D0', width: 3, fontSize: 24, opacity: 1, rotation: 0 }
  assert.equal(elementData.safeParse(shape).success, true)
  for (const change of [{ w: -1 }, { x: Infinity }, { shape: undefined }, { type: 'image' }, { boardId: owner }, { opacity: 2 }])
    assert.equal(elementData.safeParse({ ...shape, ...change }).success, false)
})
test('board routes require authentication and reject invalid input before database access', async () => {
  const user: Account = { id: owner, name: 'Owner', email: 'owner@example.com' }
  const repo: Accounts = {
    async byId(id) { return id === owner ? user : null },
    async byEmail() { return null }, async byGoogle() { return null },
    async create() { throw new Error() }, async linkGoogle() { return false },
  }
  const app = createApp(config, { accounts: repo })
  const token = jwt.sign({}, config.JWT_SECRET, { subject: owner, issuer: 'collabcanvas', audience: 'collabcanvas-web', expiresIn: 60 })
  const cookie = 'collabcanvas_session=' + token
  assert.equal((await request(app).get('/api/v1/boards')).status, 401)
  assert.equal((await request(app).get('/api/v1/boards/not-an-id').set('Cookie', cookie)).status, 400)
  assert.equal((await request(app).post('/api/v1/boards').set('Origin', config.CLIENT_ORIGIN).set('Cookie', cookie)
    .send({ title: 'Board', ownerId: editor })).status, 400)
  assert.equal((await request(app).post('/api/v1/boards').set('Cookie', cookie).send({ title: 'Board' })).status, 403)
  const failing = createApp(config, { accounts: { ...repo, async byId() { throw new Error('database unavailable') } } })
  const failure = await request(failing).get('/api/v1/boards').set('Cookie', cookie)
  assert.equal(failure.status, 500)
  assert.equal(failure.body.error.code, 'INTERNAL_ERROR')
})
