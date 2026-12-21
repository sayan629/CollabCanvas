import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { io, type Socket } from 'socket.io-client'
import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'

const origin = 'http://127.0.0.1:5175'
async function register(context: BrowserContext, name: string) {
  const page = await context.newPage()
  await page.goto('/register')
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Email', { exact: true }).fill(name + '@example.com')
  await page.getByLabel('Password', { exact: true }).fill('Canvas123')
  await page.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  return page
}
async function post(page: Page, path: string, data: unknown) {
  const response = await page.request.post(origin + path, { headers: { Origin: origin }, data })
  expect(response.ok(), path + ' ' + response.status()).toBeTruthy()
  return response.json()
}
async function patch(page: Page, path: string, data: unknown) {
  const response = await page.request.patch(origin + path, { headers: { Origin: origin }, data })
  expect(response.ok(), path + ' ' + response.status()).toBeTruthy()
  return response.json()
}
async function draw(page: Page, offset: number) {
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click()
  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('Canvas unavailable')
  await page.mouse.move(box.x + 160 + offset, box.y + 130)
  await page.mouse.down()
  await page.mouse.move(box.x + 230 + offset, box.y + 190, { steps: 5 })
  await page.mouse.up()
}
function ack<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => socket.timeout(20000).emit(event, payload, (err: Error | null, result: { ok: boolean; data: T; error?: { message: string } }) => {
    if (err || !result.ok) reject(err ?? new Error(result.error?.message))
    else resolve(result.data)
  }))
}
test('live Atlas two-user workspace, permissions, recovery and timings', async ({ browser, request }) => {
  const a = await browser.newContext({ baseURL: origin }), b = await browser.newContext({ baseURL: origin })
  try {
    const owner = await register(a, 'owner'), editor = await register(b, 'editor')
    const board = (await post(owner, '/api/v1/boards', { title: 'Live workspace' })).board
    const path = '/api/v1/boards/' + board.id
    const invitation = (await post(owner, path + '/invitations', { role: 'editor' })).invitation
    await post(editor, '/api/v1/invitations/' + invitation.token + '/accept', {})
    const start = performance.now()
    await owner.goto('/boards/' + board.id)
    await expect(owner.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    const loadMs = performance.now() - start
    await editor.goto('/boards/' + board.id)
    await expect(editor.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    await expect(owner.getByLabel('2 participants')).toBeVisible()
    await draw(owner, 0)
    await expect(editor.locator('#canvas-object-picker option')).toHaveCount(2, { timeout: 30000 })
    await draw(editor, 100)
    await expect(owner.locator('#canvas-object-picker option')).toHaveCount(3, { timeout: 30000 })
    await owner.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(editor.locator('#canvas-object-picker option')).toHaveCount(2, { timeout: 30000 })
    await owner.getByRole('button', { name: 'Redo', exact: true }).click()
    await expect(editor.locator('#canvas-object-picker option')).toHaveCount(3, { timeout: 30000 })
    const canvas = await editor.locator('canvas').boundingBox()
    if (!canvas) throw new Error('Canvas unavailable')
    await editor.mouse.move(canvas.x + 100, canvas.y + 100)
    await expect(owner.locator('.mock-cursor')).toHaveCount(1)
    const reconnect = performance.now()
    const closed = await request.post('http://127.0.0.1:5011/__test_disconnect', { headers: { 'x-e2e-control': 'local-test-only' } })
    expect(closed.ok()).toBeTruthy()
    await expect(editor.getByText(/Offline · reconnecting/)).toBeVisible({ timeout: 10000 })
    await expect(editor.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    await expect(editor.locator('#canvas-object-picker option')).toHaveCount(3)
    const recoveryMs = performance.now() - reconnect
    const me = await (await editor.request.get(origin + '/api/auth/me')).json()
    await patch(owner, path + '/members/' + me.user.id, { role: 'viewer' })
    await expect(editor.locator('.role-label')).toHaveText('viewer', { timeout: 30000 })
    await expect(editor.getByRole('button', { name: 'Rectangle', exact: true })).toBeDisabled()
    await patch(owner, path + '/members/' + me.user.id, { role: 'editor' })
    await expect(editor.locator('.role-label')).toHaveText('editor', { timeout: 30000 })
    await b.setOffline(true)
    const drop = await request.post('http://127.0.0.1:5011/__test_disconnect', { headers: { 'x-e2e-control': 'local-test-only' } })
    expect(drop.ok()).toBeTruthy()
    await expect(editor.getByText(/Offline · reconnecting/)).toBeVisible({ timeout: 15000 })
    await expect(owner.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    await editor.locator('#canvas-object-picker').selectOption({ index: 1 })
    await editor.locator('canvas').focus()
    await editor.keyboard.press('ArrowRight')
    await owner.locator('#canvas-object-picker').selectOption({ index: 1 })
    await owner.locator('canvas').focus()
    await owner.keyboard.press('ArrowDown')
    await expect(owner.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    await b.setOffline(false)
    await expect(editor.getByRole('button', { name: 'Discard pending' })).toBeVisible({ timeout: 60000 })
    await editor.getByRole('button', { name: 'Discard pending' }).click()
    await expect(editor.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    const cookies = await a.cookies()
    const cookie = cookies.map(c => c.name + '=' + c.value).join('; ')
    const socket = io('http://127.0.0.1:5011', { extraHeaders: { Cookie: cookie, Origin: origin }, transports: ['websocket'] })
    const observer = io('http://127.0.0.1:5011', { extraHeaders: { Cookie: cookie, Origin: origin }, transports: ['websocket'] })
    try {
      await Promise.all([socket, observer].map(s => new Promise<void>((resolve, reject) => { s.once('connect', () => resolve()); s.once('connect_error', reject) })))
      await ack(socket, 'board:join', { boardId: board.id })
      await ack(observer, 'board:join', { boardId: board.id })
      const snapshot = await ack<{ revision: number }>(socket, 'board:sync:request', { boardId: board.id })
      const data = { type: 'shape', shape: 'rectangle', x: 0, y: 0, w: 20, h: 20, stroke: '#111418', fill: '#B7F3D0', width: 3, fontSize: 24, opacity: 1, rotation: 0 }
      const operationId = randomUUID(), id = randomUUID()
      const t = performance.now()
      const received = new Promise<{ elapsed: number; at: number }>(resolve =>
        observer.once('element:created', () => resolve({ elapsed: performance.now() - t, at: Date.now() })))
      const reply = await ack<{ revision: number }>(socket, 'element:create', { boardId: board.id, type: 'create', operationId, revision: snapshot.revision, element: { id, data } })
      const ackMs = performance.now() - t, delivered = await received
      const timing = await (await request.get('http://127.0.0.1:5011/__test_timing/' + operationId,
        { headers: { 'x-e2e-control': 'local-test-only' } })).json()
      expect(timing.at).toBeTruthy()
      const serverToOtherMs = delivered.at - timing.at
      const duplicate = await ack<{ duplicate: boolean }>(socket, 'element:create', { boardId: board.id, type: 'create', operationId, revision: snapshot.revision, element: { id, data } })
      expect(duplicate.duplicate).toBe(true)
      expect(reply.revision).toBeGreaterThan(snapshot.revision)
      console.log('LIVE_METRICS ' + JSON.stringify({ loadMs, recoveryMs, ackMs, senderToOtherMs: delivered.elapsed, serverToOtherMs }))
    } finally { socket.disconnect(); observer.disconnect() }
    // Hold both pointers down before completing either stroke.
    for (const page of [owner, editor]) await page.getByRole('button', { name: 'Rectangle', exact: true }).click()
    const boxes = await Promise.all([owner.locator('canvas').boundingBox(), editor.locator('canvas').boundingBox()])
    if (!boxes[0] || !boxes[1]) throw new Error('Canvas unavailable')
    await owner.mouse.move(boxes[0].x + 160, boxes[0].y + 130); await owner.mouse.down()
    await editor.mouse.move(boxes[1].x + 260, boxes[1].y + 130); await editor.mouse.down()
    await owner.mouse.move(boxes[0].x + 230, boxes[0].y + 190, { steps: 5 }); await owner.mouse.up()
    await editor.mouse.move(boxes[1].x + 330, boxes[1].y + 190, { steps: 5 }); await editor.mouse.up()
    try {
      await expect.poll(async () => {
        const snapshot = await (await owner.request.get(origin + path + '/elements')).json()
        return snapshot.elements.length
      }, { timeout: 60000 }).toBe(5)
    } catch (error) {
      for (const page of [owner, editor]) console.log('DRAW_DIAGNOSTIC', await page.locator('.workspace-status').innerText(),
        await page.locator('#canvas-object-picker option').count())
      throw error
    }
    await editor.reload()
    await expect(editor.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    await expect(editor.locator('#canvas-object-picker option')).toHaveCount(6)
    const removed = await owner.request.delete(origin + path + '/members/' + me.user.id, { headers: { Origin: origin } })
    expect(removed.ok()).toBeTruthy()
    await expect(editor).toHaveURL(/\/dashboard$/, { timeout: 30000 })
  } finally { await a.close(); await b.close() }
})

test('live image placement, board management and large board rendering', async ({ browser, request }) => {
  const context = await browser.newContext({ baseURL: origin })
  try {
    const page = await register(context, 'artist')
    const board = (await post(page, '/api/v1/boards', { title: 'Image study' })).board
    await page.goto('/boards/' + board.id)
    await expect(page.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAYCAIAAAAUMWhjAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAMElEQVRIiWNQPV5FU8QwasHx0SCqGk1FqqMZrWq0qFAdLU2Pj1Y4qqNV5vHB3aoAAIA1Mj03SI3iAAAAAElFTkSuQmCC', 'base64')
    await page.getByRole('button', { name: 'Insert image' }).click()
    await page.getByLabel('Choose image').setInputFiles({ name: 'study.png', mimeType: 'image/png', buffer: png })
    await expect(page.getByAltText('Preview of study.png')).toBeVisible()
    const t = performance.now()
    const uploadResponse = page.waitForResponse(r => r.url().includes('/api/v1/uploads/images') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Place on canvas' }).click()
    const uploaded = await uploadResponse
    expect(uploaded.ok()).toBeTruthy()
    const uploadMs = performance.now() - t
    const image = (await uploaded.json()).image
    const key = uploaded.request().headers()['idempotency-key']
    expect(key).toBeTruthy()
    const retry = await page.request.post(origin + '/api/v1/uploads/images?boardId=' + board.id, {
      headers: { Origin: origin, 'Idempotency-Key': key },
      multipart: { file: { name: 'study.png', mimeType: 'image/png', buffer: png } },
    })
    expect(retry.ok()).toBeTruthy()
    expect((await retry.json()).image.id).toBe(image.id)
    await expect(page.locator('#canvas-object-picker option')).toHaveCount(2)
    await expect.poll(async () => (await page.request.get(origin + '/api/v1/boards/' + board.id + '/elements')).json()
      .then(s => s.elements.length)).toBe(1)
    const getStart = performance.now()
    const read = await page.request.get(origin + '/api/v1/uploads/images/' + image.id + '?boardId=' + board.id)
    expect(read.ok()).toBeTruthy()
    expect((await read.body()).equals(png)).toBeTruthy()
    const retrievalMs = performance.now() - getStart
    const deletion = await page.request.delete(origin + '/api/v1/uploads/images/' + image.id + '?boardId=' + board.id, { headers: { Origin: origin } })
    expect(deletion.status()).toBe(409)
    await page.reload()
    await expect(page.getByText('Connected', { exact: true })).toBeVisible({ timeout: 30000 })
    await expect(page.locator('#canvas-object-picker option')).toHaveCount(2)
    const large = (await post(page, '/api/v1/boards', { title: 'Large study' })).board
    const seed = await request.post('http://127.0.0.1:5011/__test_seed/' + large.id, { headers: { 'x-e2e-control': 'local-test-only' } })
    expect(seed.ok()).toBeTruthy()
    const loadStart = performance.now()
    await page.goto('/boards/' + large.id)
    await expect(page.getByText('Connected', { exact: true })).toBeVisible({ timeout: 60000 })
    await expect(page.locator('#canvas-object-picker option')).toHaveCount(1001)
    const largeLoadMs = performance.now() - loadStart
    const frameMs = await page.evaluate(() => new Promise<number[]>(resolve => {
      const times: number[] = []
      let previous = 0
      function frame(now: number) {
        if (previous) times.push(now - previous)
        previous = now
        if (times.length >= 30) resolve(times)
        else requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    }))
    console.log('IMAGE_LARGE_METRICS ' + JSON.stringify({ uploadMs, retrievalMs, largeLoadMs,
      animationFrameMedianMs: [...frameMs].sort((a, b) => a - b)[15], objectCount: 1000 }))
    await page.goto('/dashboard')
    await expect(page.getByRole('button', { name: 'Search boards' }).or(page.getByLabel('Search boards'))).toBeVisible()
    await page.getByLabel('Search boards').fill('Large study')
    await expect(page.getByRole('button', { name: 'Open Large study' })).toBeVisible()
    await page.getByRole('button', { name: 'Add to favorites: Large study' }).click()
    await expect(page.getByRole('button', { name: 'Remove from favorites: Large study' })).toBeVisible()
    await page.getByLabel('Search boards').fill('')
    await page.getByLabel('Actions for Large study').click()
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    await page.getByLabel('Board name').fill('Renamed study')
    await page.getByRole('button', { name: 'Save name' }).click()
    await expect(page.getByRole('button', { name: 'Open Renamed study' })).toBeVisible()
    await page.getByLabel('Actions for Renamed study').click()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete board' }).click()
    await expect(page.getByRole('button', { name: 'Open Renamed study' })).toHaveCount(0)
  } finally { await context.close() }
})
