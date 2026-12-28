import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import { createApp } from '../src/app.js'
import { User, type Accounts, type Account } from '../src/user.js'
import type { Config } from '../src/config.js'
import { validateGoogleClaims } from '../src/google.js'

const config: Config = { NODE_ENV: 'test', PORT: 5000, CLIENT_ORIGIN: 'http://localhost:5173', MONGODB_URI: 'mongodb://localhost/test', JWT_SECRET: 'test-secret-'.repeat(5), JWT_EXPIRES_SECONDS: 3600 }
const users = new Map<string, Account>()
const repo: Accounts = {
  async byEmail(email) { return [...users.values()].find(u => u.email === email) ?? null },
  async byGoogle(sub) { return [...users.values()].find(u => u.googleSub === sub) ?? null },
  async byId(id) { return users.get(id) ?? null },
  async create(data) {
    if ([...users.values()].some(u => u.email === data.email || (data.googleSub && u.googleSub === data.googleSub))) throw Object.assign(new Error(), { code: 11000 })
    const user = { ...data, id: crypto.randomUUID() }; users.set(user.id, user); return user
  },
  async linkGoogle(id, sub) {
    const user = users.get(id)
    if (!user || user.googleSub || [...users.values()].some(u => u.googleSub === sub)) return false
    user.googleSub = sub; return true
  },
}
const google = { async verify(token: string) {
  if (token !== 'valid') throw new Error('invalid')
  return { sub: 'google-sub', email: 'google@example.com', name: 'Google User' }
} }
const app = createApp(config, { accounts: repo, google, databaseHealthy: () => true, rateLimitMax: 1000 })
const origin = config.CLIENT_ORIGIN
const post = (path: string) => request(app).post('/api/auth/' + path).set('Origin', origin)
before(async () => {})
after(async () => { await mongoose.disconnect() })
test('MongoDB repository integration when configured', { skip: !process.env.TEST_MONGODB_URI }, async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI!, { serverSelectionTimeoutMS: 5000 })
  await User.init()
  const { accounts } = await import('../src/user.js')
  const email = crypto.randomUUID() + '@example.com'
  const user = await accounts.create({ name: 'Integration test', email })
  try {
    assert.equal((await accounts.byEmail(email))?.id, user.id)
    await assert.rejects(accounts.create({ name: 'Duplicate', email }))
  } finally { await User.deleteOne({ _id: user.id }) }
})
test('registration, sessions, login and logout', async () => {
  const data = { name: 'Studio', email: ' Studio@example.com ', password: 'Canvas123' }
  for (const body of [{}, { ...data, email: 'bad' }, { ...data, password: 'weak' }])
    assert.equal((await post('register').send(body)).status, 400)
  const created = await post('register').send(data)
  assert.equal(created.status, 201)
  assert.equal(created.body.user.email, 'studio@example.com')
  assert.equal(created.body.user.passwordHash, undefined)
  const cookie = created.headers['set-cookie'][0].split(';')[0]
  assert.match(created.headers['set-cookie'][0], /HttpOnly/)
  assert.equal((await post('register').send(data)).status, 409)
  assert.equal((await post('login').send({ ...data, password: 'wrong' })).status, 401)
  assert.equal((await post('login').send(data)).status, 200)
  assert.equal((await request(app).get('/api/auth/me').set('Cookie', cookie)).status, 200)
  assert.equal((await request(app).get('/api/auth/me')).status, 401)
  for (const token of ['invalid', jwt.sign({}, config.JWT_SECRET, { subject: created.body.user.id, issuer: 'collabcanvas', audience: 'collabcanvas-web', expiresIn: -1 })])
    assert.equal((await request(app).get('/api/auth/me').set('Cookie', 'collabcanvas_session=' + token)).status, 401)
  const logout = await post('logout').send({})
  assert.equal(logout.status, 200)
  assert.match(logout.headers['set-cookie'][0], /Expires=/)
})
test('Google identity, collisions and explicit linking', async () => {
  assert.equal((await post('google').send({ credential: 'bad' })).status, 401)
  const created = await post('google').send({ credential: 'valid' })
  assert.equal(created.status, 200)
  assert.equal((await post('google').send({ credential: 'valid' })).body.user.id, created.body.user.id)
  assert.equal((await post('login').send({ email: 'google@example.com', password: 'Canvas123' })).status, 401)
  await post('register').send({ name: 'Other', email: 'collision@example.com', password: 'Canvas123' })
  const collision = createApp(config, { accounts: repo, google: { async verify() { return { sub: 'other-sub', email: 'collision@example.com', name: 'Other' } } } })
  assert.equal((await request(collision).post('/api/auth/google').set('Origin', origin).send({ credential: 'valid' })).status, 409)
})
test('health, origin, malformed JSON, rate limits and errors', async () => {
  assert.equal((await request(app).get('/api/health')).status, 200)
  assert.equal((await request(app).post('/api/auth/logout').set('Origin', 'https://evil.example').send({})).status, 403)
  assert.equal((await request(app).post('/api/auth/login').set('Origin', origin).set('Content-Type','application/json').send('{')).status, 400)
  assert.equal((await request(app).get('/missing')).status, 404)
  const limited = createApp(config, { rateLimitMax: 1 })
  await request(limited).post('/api/auth/login').set('Origin', origin).send({})
  assert.equal((await request(limited).post('/api/auth/login').set('Origin', origin).send({})).status, 429)
  const cors = await request(app).get('/api/health').set('Origin', origin)
  assert.equal(cors.headers['access-control-allow-origin'], origin)
})
test('explicit bearer sessions authenticate without cookies and reject invalid tokens', async () => {
  const created = await post('register').set('X-Session-Transport', 'bearer')
    .send({ name: 'Bearer User', email: 'bearer@example.com', password: 'Canvas123' })
  assert.equal(created.status, 201)
  assert.equal(created.headers['set-cookie'], undefined)
  const token = created.body.sessionToken
  assert.equal(typeof token, 'string')
  assert.equal((await request(app).get('/api/auth/me').set('Authorization', 'Bearer ' + token)).status, 200)
  assert.equal((await request(app).get('/api/auth/me').set('Authorization', 'Bearer invalid')).status, 401)
  const loggedIn = await post('login').set('X-Session-Transport', 'bearer')
    .send({ email: 'bearer@example.com', password: 'Canvas123', remember: false })
  assert.equal(typeof loggedIn.body.sessionToken, 'string')
  assert.equal((await request(app).get('/api/auth/me').set('Authorization', 'Bearer ' + token).set('Cookie', 'collabcanvas_session=invalid')).status, 200)
  assert.equal((await post('logout').set('Authorization', 'Bearer ' + token).send({})).status, 200)
})
test('Google claim checks reject wrong issuer, audience, expiry and unverified email', () => {
  const claims = { iss: 'https://accounts.google.com', aud: 'client', exp: Math.floor(Date.now()/1000) + 600, email_verified: true, email: 'person@example.com', sub: 'subject' }
  assert.equal(validateGoogleClaims(claims, 'client').sub, 'subject')
  for (const change of [{ iss: 'evil' }, { aud: 'other' }, { exp: 1 }, { email_verified: false }, { sub: '' }])
    assert.throws(() => validateGoogleClaims({ ...claims, ...change }, 'client'))
})
test('explicit Google linking requires password reauthentication and preserves password', async () => {
  const created = await post('register').send({ name: 'Link User', email: 'link@example.com', password: 'Canvas123' })
  const cookie = created.headers['set-cookie'][0].split(';')[0]
  const linking = createApp(config, { accounts: repo, google: { async verify() { return { sub: 'link-sub', email: 'link@example.com', name: 'Link User' } } } })
  const link = (password: string) => request(linking).post('/api/auth/google/link').set('Origin', origin).set('Cookie', cookie).send({ credential: 'valid', password })
  assert.equal((await link('wrong')).status, 401)
  assert.equal((await link('Canvas123')).status, 200)
  assert.equal((await post('login').send({ email: 'link@example.com', password: 'Canvas123' })).status, 200)
})
