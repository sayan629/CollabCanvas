import 'dotenv/config'
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import mongoose from 'mongoose'
import request from 'supertest'
import sharp from 'sharp'
import { loadConfig } from '../src/config.js'
import { createApp } from '../src/app.js'
import { LocalImageStorage } from '../src/imageStorage.js'
import { imageService, MAX_IMAGE_BYTES } from '../src/imageService.js'
import { ImageAsset, ImageReference } from '../src/imageModels.js'
import { Board, BoardElement, Invitation, MutationReceipt } from '../src/boardModels.js'
import { User } from '../src/user.js'

test('live Atlas image uploads, authorization, references and filesystem recovery', {
  skip: process.env.RUN_LIVE_MONGO !== '1', timeout: 300000,
}, async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'cc-images-live-'))
  const config = { ...loadConfig(), NODE_ENV: 'test' as const, UPLOAD_DIR: root }
  const dbName = 'ccverify_' + randomUUID().replaceAll('-', '').slice(0, 24)
  const storage = new LocalImageStorage(root)
  const app = createApp(config, { imageStorage: storage })
  const origin = config.CLIENT_ORIGIN
  const post = (path: string, cookie: string, body: object) => request(app).post(path).set('Origin', origin).set('Cookie', cookie).send(body)
  const upload = (boardId: string, cookie: string, bytes: Buffer, filename: string, mime: string) =>
    request(app).post('/api/v1/uploads/images?boardId=' + boardId).set('Origin', origin).set('Cookie', cookie)
      .attach('file', bytes, { filename, contentType: mime })
  const read = (imageId: string, boardId: string, cookie: string) => request(app).get('/api/v1/uploads/images/' + imageId + '?boardId=' + boardId).set('Cookie', cookie)
  const remove = (imageId: string, boardId: string, cookie: string) => request(app).delete('/api/v1/uploads/images/' + imageId + '?boardId=' + boardId).set('Origin', origin).set('Cookie', cookie)
  try {
    await mongoose.connect(config.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 8000, socketTimeoutMS: 20000 })
    await Promise.all([User.init(), Board.init(), BoardElement.init(), Invitation.init(), MutationReceipt.init(), ImageAsset.init(), ImageReference.init()])
    async function register(name: string) {
      const response = await request(app).post('/api/auth/register').set('Origin', origin)
        .send({ name, email: name + '@example.com', password: 'Canvas123' })
      assert.equal(response.status, 201)
      return response.headers['set-cookie'][0].split(';')[0] as string
    }
    const owner = await register('owner'), editor = await register('editor'), viewer = await register('viewer'), outsider = await register('outsider')
    const board = (await post('/api/v1/boards', owner, { title: 'Images' })).body.board.id as string
    const path = '/api/v1/boards/' + board
    for (const [cookie, role] of [[editor, 'editor'], [viewer, 'viewer']]) {
      const invite = await post(path + '/invitations', owner, { role })
      assert.equal((await post('/api/v1/invitations/' + invite.body.invitation.token + '/accept', cookie, {})).status, 200)
    }
    const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#25C77A' } }).png().toBuffer()
    const imageIds: string[] = []
    for (const [format, mime, ext] of [['png', 'image/png', 'png'], ['jpeg', 'image/jpeg', 'jpg'], ['webp', 'image/webp', 'webp']] as const) {
      const bytes = await sharp(png).toFormat(format).toBuffer()
      const result = await upload(board, editor, bytes, 'picture.' + ext, mime)
      assert.equal(result.status, 201)
      const image = result.body.image
      assert.equal(image.width, 12)
      assert.equal(image.height, 8)
      assert.equal(image.size, bytes.length)
      assert.equal(image.storageId, undefined)
      assert.equal(JSON.stringify(image).includes(root), false)
      imageIds.push(image.id)
      const retrieved = await read(image.id, board, viewer)
      assert.equal(retrieved.status, 200)
      assert.equal(retrieved.headers['content-type'], mime)
      assert.deepEqual(retrieved.body, bytes)
    }
    const id = imageIds[0]
    assert.equal((await request(app).post('/api/v1/uploads/images?boardId=' + board).set('Origin', origin).attach('file', png, 'picture.png')).status, 401)
    assert.equal((await upload(board, viewer, png, 'picture.png', 'image/png')).status, 403)
    assert.equal((await upload(board, outsider, png, 'picture.png', 'image/png')).status, 404)
    assert.equal((await read(id, board, outsider)).status, 404)
    assert.equal((await remove(id, board, viewer)).status, 403)
    assert.equal((await remove(id, board, outsider)).status, 404)
    assert.equal((await read('bad-id', board, owner)).status, 400)
    for (const [bytes, filename, mime] of [
      [png, 'picture.gif', 'image/gif'], [png, 'picture.jpg', 'image/jpeg'],
      [png, 'picture.jpg', 'image/png'], [Buffer.from('not an image'), 'picture.png', 'image/png'],
      [png.subarray(0, 20), 'picture.png', 'image/png'], [Buffer.alloc(0), 'empty.png', 'image/png'],
    ] as const) assert.equal((await upload(board, owner, bytes, filename, mime)).status, 400, filename)
    const boundary = 'collabcanvas-test-boundary'
    const traversal = Buffer.concat([
      Buffer.from('--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="../escape.png"\r\nContent-Type: image/png\r\n\r\n'),
      png, Buffer.from('\r\n--' + boundary + '--\r\n'),
    ])
    assert.equal((await request(app).post('/api/v1/uploads/images?boardId=' + board).set('Origin', origin)
      .set('Cookie', owner).set('Content-Type', 'multipart/form-data; boundary=' + boundary).send(traversal)).status, 400)
    assert.equal((await upload(board, owner, Buffer.alloc(MAX_IMAGE_BYTES + 1), 'large.png', 'image/png')).status, 413)
    const snapshot = await request(app).get(path + '/elements').set('Cookie', owner)
    const data = { type: 'image', x: 1, y: 2, w: 12, h: 8, stroke: '#111418', fill: '#B7F3D0',
      width: 3, fontSize: 24, opacity: 1, rotation: 0, assetId: id, alt: 'Picture', intrinsicWidth: 12, intrinsicHeight: 8 }
    assert.equal((await post(path + '/elements', owner, {
      operationId: randomUUID(), revision: snapshot.body.revision, element: { id: 'image-1', data },
    })).status, 201)
    assert.equal((await remove(id, board, owner)).status, 409)
    const copy = await post(path + '/duplicate', editor, {})
    assert.equal(copy.status, 201)
    const copyId = copy.body.board.id as string
    const current = await request(app).get(path + '/elements').set('Cookie', owner)
    assert.equal((await request(app).delete(path + '/elements/image-1').set('Origin', origin).set('Cookie', owner)
      .send({ operationId: randomUUID(), revision: current.body.revision })).status, 200)
    assert.equal((await remove(id, board, owner)).status, 409)
    assert.equal((await read(id, copyId, editor)).status, 200)
    assert.equal((await request(app).delete('/api/v1/boards/' + copyId).set('Origin', origin).set('Cookie', editor)).status, 200)
    const reopened = createApp(config, { imageStorage: new LocalImageStorage(root) })
    assert.equal((await request(reopened).get('/api/v1/uploads/images/' + id + '?boardId=' + board).set('Cookie', owner)).status, 200)
    const uri = new URL(config.MONGODB_URI)
    if (uri.protocol === 'mongodb:' && !uri.searchParams.has('authSource'))
      uri.searchParams.set('authSource', decodeURIComponent(uri.pathname.slice(1)) || 'admin')
    uri.pathname = '/' + dbName
    async function readAfterRestart() {
      const listener = createServer().listen(0, '127.0.0.1')
      await once(listener, 'listening')
      const address = listener.address()
      assert.ok(address && typeof address !== 'string')
      const port = address.port
      await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()))
      const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
        env: { ...process.env, MONGODB_URI: uri.toString(), UPLOAD_DIR: root, NODE_ENV: 'test', PORT: String(port) }, stdio: 'ignore',
      })
      try {
        const base = 'http://127.0.0.1:' + port
        for (let i = 0; i < 400; i++) {
          if (child.exitCode !== null || child.signalCode !== null) throw new Error('Backend exited during startup.')
          let healthy = false
          try { healthy = (await fetch(base + '/api/health')).ok } catch { /* starting */ }
          if (healthy) {
            const response = await fetch(base + '/api/v1/uploads/images/' + id + '?boardId=' + board, { headers: { Cookie: owner } })
            assert.equal(response.status, 200)
            assert.deepEqual(Buffer.from(await response.arrayBuffer()), png)
            return
          }
          await delay(200)
        }
        throw new Error('Backend startup timed out.')
      } finally {
        if (child.exitCode === null && child.signalCode === null) {
          const exited = once(child, 'exit')
          child.kill()
          await exited
        }
      }
    }
    await readAfterRestart()
    await readAfterRestart()
    assert.equal((await remove(id, board, owner)).status, 200)
    assert.equal((await read(id, board, owner)).status, 404)

    const createFailure = mock.method(ImageAsset, 'create', async () => { throw new Error('Database unavailable') })
    try { assert.equal((await upload(board, owner, png, 'picture.png', 'image/png')).status, 500) }
    finally { createFailure.mock.restore() }
    assert.equal((await fs.readdir(join(root, 'staging'))).length, 0)
    const update = ImageAsset.findOneAndUpdate.bind(ImageAsset)
    let failed = false
    const finalizeFailure = mock.method(ImageAsset, 'findOneAndUpdate', (...args: Parameters<typeof ImageAsset.findOneAndUpdate>) => {
      if (!failed) { failed = true; throw new Error('Database unavailable') }
      return update(...args)
    })
    try { assert.equal((await upload(board, owner, png, 'picture.png', 'image/png')).status, 500) }
    finally { finalizeFailure.mock.restore() }
    assert.equal(await ImageAsset.countDocuments({ state: { $ne: 'ready' } }), 0)
    const brokenStorage = new LocalImageStorage(root)
    brokenStorage.promote = async () => { throw new Error('Filesystem unavailable') }
    const brokenApp = createApp(config, { imageStorage: brokenStorage })
    const broken = await request(brokenApp).post('/api/v1/uploads/images?boardId=' + board).set('Origin', origin).set('Cookie', owner)
      .attach('file', png, { filename: 'picture.png', contentType: 'image/png' })
    assert.equal(broken.status, 500)
    assert.equal(await ImageAsset.countDocuments({ state: 'staging' }), 0)
    const extra = await upload(board, owner, png, 'picture.png', 'image/png')
    assert.equal(extra.status, 201)
    const extraId = extra.body.image.id as string
    const rev = (await request(app).get(path + '/elements').set('Cookie', owner)).body.revision as number
    const race = await Promise.all([
      post(path + '/elements', owner, { operationId: randomUUID(), revision: rev, element: { id: 'race', data: { ...data, assetId: extraId } } }),
      remove(extraId, board, owner),
    ])
    assert.ok((race[0].status === 201 && race[1].status === 409) || (race[0].status === 400 && race[1].status === 200))
    if (race[0].status === 201) {
      const latest = (await request(app).get(path + '/elements').set('Cookie', owner)).body.revision
      assert.equal((await request(app).delete(path + '/elements/race').set('Origin', origin).set('Cookie', owner)
        .send({ operationId: randomUUID(), revision: latest })).status, 200)
      assert.equal((await remove(extraId, board, owner)).status, 200)
    }
    const failureImage = await upload(board, owner, png, 'picture.png', 'image/png')
    assert.equal(failureImage.status, 201)
    const failureId = failureImage.body.image.id as string
    const brokenDelete = new LocalImageStorage(root)
    brokenDelete.remove = async () => { throw new Error('Filesystem unavailable') }
    const deleteApp = createApp(config, { imageStorage: brokenDelete })
    assert.equal((await request(deleteApp).delete('/api/v1/uploads/images/' + failureId + '?boardId=' + board)
      .set('Origin', origin).set('Cookie', owner)).status, 500)
    assert.equal((await remove(failureId, board, owner)).status, 200)
    const abandonedBoard = (await post('/api/v1/boards', owner, { title: 'Removed board' })).body.board.id as string
    const abandoned = await upload(abandonedBoard, owner, png, 'picture.png', 'image/png')
    assert.equal(abandoned.status, 201)
    const abandonedId = abandoned.body.image.id as string
    assert.equal((await request(app).delete('/api/v1/boards/' + abandonedBoard).set('Origin', origin).set('Cookie', owner)).status, 200)
    await ImageAsset.updateOne({ _id: abandonedId }, { $set: { updatedAt: new Date(Date.now() - 48 * 3600000) } }, { timestamps: false })
    const orphanService = imageService(storage)
    assert.equal((await orphanService.cleanup()).candidates, 1)
    assert.equal((await orphanService.cleanup(true)).candidates, 1)
    assert.equal(await ImageAsset.exists({ _id: abandonedId }), null)
    const stage = await storage.beginStage()
    await fs.writeFile(stage.path, png)
    const orphan = randomUUID()
    await storage.promote(stage.id, orphan)
    await storage.finishStage(stage.id)
    const old = new Date(Date.now() - 48 * 3600000)
    const orphanPath = join(root, 'images', orphan)
    await fs.utimes(orphanPath, old, old)
    const service = imageService(storage)
    assert.equal((await service.cleanup()).candidates, 1)
    assert.equal((await fs.stat(orphanPath)).isFile(), true)
    assert.equal((await service.cleanup(true)).candidates, 1)
    await assert.rejects(fs.stat(orphanPath))
    assert.equal(await ImageAsset.countDocuments({ state: 'ready' }), 2)
  } finally {
    try {
      if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase()
    } finally {
      await mongoose.disconnect()
      assert.ok(resolve(root).startsWith(resolve(tmpdir()) + sep + 'cc-images-live-'))
      await fs.rm(root, { recursive: true, force: true })
    }
  }
})
