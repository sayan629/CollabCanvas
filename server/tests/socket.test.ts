import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import type { Socket as ClientSocket } from 'socket.io-client'
import jwt from 'jsonwebtoken'
import { createApp } from '../src/app.js'
import { attachCollaboration } from '../src/collaboration.js'
import type { Config } from '../src/config.js'
import type { Accounts } from '../src/user.js'
import { connect, openSocket, send } from './socketHelpers.js'

test('Socket.IO handshake validates application sessions', async () => {
  const config: Config = {
    NODE_ENV: 'test', PORT: 5000, CLIENT_ORIGIN: 'http://localhost:5173',
    MONGODB_URI: 'mongodb://localhost/test', JWT_SECRET: 'test-secret-'.repeat(5), JWT_EXPIRES_SECONDS: 3600,
  }
  const id = '111111111111111111111111'
  const repo: Accounts = {
    async byId(value) { return value === id ? { id, name: 'Owner', email: 'owner@example.com' } : null },
    async byEmail() { return null }, async byGoogle() { return null },
    async create() { throw new Error() }, async linkGoogle() { return false },
  }
  const server = createServer(createApp(config, { accounts: repo }))
  const collaboration = attachCollaboration(server, config, repo)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const token = (expiresIn: number) => jwt.sign({}, config.JWT_SECRET, { subject: id, issuer: 'collabcanvas', audience: 'collabcanvas-web', expiresIn })
  const sockets: ClientSocket[] = []
  try {
    for (const credential of [undefined, 'invalid', token(-1)]) {
      const socket = openSocket(url, config.CLIENT_ORIGIN, credential ? 'collabcanvas_session=' + credential : undefined)
      sockets.push(socket)
      await assert.rejects(connect(socket), /valid session/)
    }
    const valid = openSocket(url, config.CLIENT_ORIGIN, 'collabcanvas_session=' + token(60))
    sockets.push(valid)
    await connect(valid)
    const notJoined = await send(valid, 'cursor:move', { boardId: id, x: 1, y: 2 })
    assert.equal(notJoined.ok, false)
    const bearer = openSocket(url, config.CLIENT_ORIGIN)
    bearer.auth = { token: token(60) }
    sockets.push(bearer)
    await connect(bearer)
    const invalidBearer = openSocket(url, config.CLIENT_ORIGIN)
    invalidBearer.auth = { token: 'invalid' }
    sockets.push(invalidBearer)
    await assert.rejects(connect(invalidBearer), /valid session/)
  } finally {
    sockets.forEach(socket => socket.disconnect())
    collaboration.dispose()
    await new Promise<void>(resolve => collaboration.io.close(() => resolve()))
  }
})
