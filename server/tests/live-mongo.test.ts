import 'dotenv/config'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { createApp } from '../src/app.js'
import { User } from '../src/user.js'
import { loadConfig } from '../src/config.js'

test('live MongoDB authentication survives reconnection', { skip: process.env.RUN_LIVE_MONGO !== '1' }, async () => {
  const config = loadConfig()
  const dbName = 'ccverify_' + randomUUID().replaceAll('-', '').slice(0, 24)
  const connect = () => mongoose.connect(config.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 8000, socketTimeoutMS: 15000, waitQueueTimeoutMS: 10000 })
  const app = createApp(config, { databaseHealthy: () => mongoose.connection.readyState === 1, rateLimitMax: 100 })
  const origin = config.CLIENT_ORIGIN
  const post = (path: string) => request(app).post('/api/auth/' + path).set('Origin', origin)
  const body = { name: 'Verification', email: 'verification@example.com', password: 'Canvas123' }
  try {
    await connect()
    await User.init()
    assert.equal((await request(app).get('/api/health')).status, 200)
    const indexes = await User.collection.indexes()
    assert.ok(indexes.some(index => index.key.email === 1 && index.unique))
    assert.ok(indexes.some(index => index.key.googleSub === 1 && index.unique && index.partialFilterExpression))
    const registration = await post('register').send(body)
    assert.equal(registration.status, 201)
    const id = registration.body.user.id as string
    assert.equal((await post('register').send(body)).status, 409)
    await mongoose.disconnect()
    assert.equal((await request(app).get('/api/health')).status, 503)
    await connect()
    const login = await post('login').send(body)
    assert.equal(login.status, 200)
    assert.equal(login.body.user.id, id)
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    assert.equal((await request(app).get('/api/auth/me').set('Cookie', cookie)).body.user.id, id)
    const logout = await post('logout').set('Cookie', cookie).send({})
    assert.equal(logout.status, 200)
    assert.match(logout.headers['set-cookie'][0], /Expires=/)
  } finally {
    try {
      if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase()
    } finally { await mongoose.disconnect() }
  }
})

test('live backend restart preserves registered users', { skip: process.env.RUN_LIVE_MONGO !== '1' }, async () => {
  const config = loadConfig()
  const dbName = 'ccverify_' + randomUUID().replaceAll('-', '').slice(0, 24)
  const uri = new URL(config.MONGODB_URI)
  const originalDb = decodeURIComponent(uri.pathname.slice(1)) || 'admin'
  if (!uri.searchParams.has('authSource') && uri.protocol === 'mongodb:') uri.searchParams.set('authSource', originalDb)
  uri.pathname = '/' + dbName
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const address = listener.address()
  assert.ok(address && typeof address !== 'string')
  const port = address.port
  await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()))
  const base = 'http://127.0.0.1:' + port
  let child: ChildProcess | undefined
  async function stop() {
    if (!child) return
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      child.kill()
      await exited
    }
    child = undefined
  }
  async function start() {
    child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
      env: { ...process.env, MONGODB_URI: uri.toString(), PORT: String(port), NODE_ENV: 'test' },
      stdio: 'ignore',
    })
    for (let i = 0; i < 400; i++) {
      if (child.exitCode !== null || child.signalCode !== null) throw new Error('Backend exited during startup')
      try { if ((await fetch(base + '/api/health')).ok) return } catch { /* starting */ }
      await delay(200)
    }
    throw new Error('Backend startup timed out')
  }
  const post = (path: string, body: object) => fetch(base + '/api/auth/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: config.CLIENT_ORIGIN }, body: JSON.stringify(body),
  })
  try {
    await start()
    const body = { name: 'Restart verification', email: 'restart@example.com', password: 'Canvas123' }
    const registered = await post('register', body)
    assert.equal(registered.status, 201)
    const registeredId = (await registered.json() as { user: { id: string } }).user.id
    await stop()
    await start()
    const login = await post('login', body)
    assert.equal(login.status, 200)
    assert.equal((await login.json() as { user: { id: string } }).user.id, registeredId)
    const cookie = login.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie)
    assert.equal((await fetch(base + '/api/auth/me', { headers: { Cookie: cookie } })).status, 200)
    assert.equal((await post('register', body)).status, 409)
    assert.equal((await post('login', { ...body, password: 'wrong' })).status, 401)
    assert.equal((await post('logout', {})).status, 200)
  } finally {
    await stop()
    try {
      await mongoose.connect(config.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 8000, socketTimeoutMS: 15000 })
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase()
    } finally { await mongoose.disconnect() }
  }
})
