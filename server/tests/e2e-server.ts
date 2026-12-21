import 'dotenv/config'
import mongoose from 'mongoose'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { createServer } from 'node:http'
import { loadConfig } from '../src/config.js'
import { createApp } from '../src/app.js'
import { attachCollaboration } from '../src/collaboration.js'
import { Board, BoardElement } from '../src/boardModels.js'
import { onBoardEvent } from '../src/boardEvents.js'

const config = loadConfig()
const dbName = 'cce2e_' + randomUUID().replaceAll('-', '')
const root = await mkdtemp(join(tmpdir(), 'collabcanvas-e2e-'))
try {
  await mongoose.connect(config.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 10000 })
  const app = createApp({ ...config, UPLOAD_DIR: root }, { databaseHealthy: () => true })
  const emitted = new Map<string, number>()
  const server = createServer((req, res) => {
    const timing = /^\/__test_timing\/([a-f0-9-]{36})$/.exec(req.url ?? '')
    if (req.method === 'GET' && timing && req.headers['x-e2e-control'] === 'local-test-only') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ at: emitted.get(timing[1]) ?? null }))
      return
    }
    if (req.method === 'POST' && req.url === '/__test_shutdown' && req.headers['x-e2e-control'] === 'local-test-only') {
      void stop(() => res.writeHead(200).end()).catch(() => res.writeHead(500).end())
      return
    }
    if (req.method === 'POST' && req.url === '/__test_disconnect' && req.headers['x-e2e-control'] === 'local-test-only') {
      for (const socket of live.io.sockets.sockets.values()) socket.conn.close()
      res.writeHead(200).end()
      return
    }
    const match = /^\/__test_seed\/([a-f0-9]{24})$/.exec(req.url ?? '')
    if (req.method === 'POST' && match && req.headers['x-e2e-control'] === 'local-test-only') {
      void (async () => {
        const board = await Board.findById(match[1])
        if (!board || await BoardElement.exists({ boardId: match[1] })) { res.writeHead(400).end(); return }
        await BoardElement.insertMany(Array.from({ length: 1000 }, (_, i) => ({
          boardId: match[1], elementId: 'seed-' + i, createdBy: board.ownerId, updatedBy: board.ownerId,
          data: { type: 'shape', shape: 'rectangle', x: (i % 40) * 25, y: Math.floor(i / 40) * 25,
            w: 18, h: 18, stroke: '#111418', fill: '#B7F3D0', width: 3, fontSize: 24, opacity: 1, rotation: 0 },
        })))
        await Board.updateOne({ _id: board._id }, { $inc: { revision: 1 } })
        res.writeHead(200).end()
      })().catch(() => res.writeHead(500).end())
      return
    }
    app(req, res)
  })
  const live = attachCollaboration(server, config)
  const unsubscribe = onBoardEvent(event => {
    if (event.type === 'mutation') emitted.set(event.operationId, Date.now())
    if (emitted.size > 1000) emitted.delete(emitted.keys().next().value!)
  })
  server.listen(config.PORT, '127.0.0.1', () => console.log('CollabCanvas isolated E2E server ready.'))
  let stopping = false
  async function stop(done?: () => void) {
    if (stopping) return
    stopping = true
    live.dispose()
    unsubscribe()
    live.io.disconnectSockets(true)
    if (/^cce2e_[a-f0-9]{32}$/.test(dbName)) await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
    if (resolve(root).startsWith(resolve(tmpdir()) + sep + 'collabcanvas-e2e-')) await rm(root, { recursive: true, force: true })
    done?.()
    setTimeout(() => { live.io.close(); process.exit(0) }, 200)
  }
  process.on('SIGINT', () => void stop())
  process.on('SIGTERM', () => void stop())
} catch {
  console.error('Isolated E2E server could not start.')
  await mongoose.disconnect()
  process.exitCode = 1
}
