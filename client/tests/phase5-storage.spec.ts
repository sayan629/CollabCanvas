import { test, expect } from '@playwright/test'

test('legacy canvas migrates to IndexedDB without deleting the recovery copy', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { indexedBoardStorage } = await import('../src/canvas/indexedStorage')
    const user = crypto.randomUUID(), board = crypto.randomUUID()
    const key = `collabcanvas-canvas-v1:${user}:${board}`
    const legacy = { version: 1, elements: [{ id: 'old-1', type: 'shape', shape: 'rectangle', x: 10, y: 20, w: 40, h: 30,
      stroke: '#111418', fill: '#B7F3D0', width: 3, fontSize: 24, opacity: 1, rotation: 0 }] }
    localStorage.setItem(key, JSON.stringify(legacy))
    const first = await indexedBoardStorage.load(user, board)
    const second = await indexedBoardStorage.load(user, board)
    const database = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('collabcanvas-preview-v1'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    const stored = await new Promise<typeof legacy>((resolve, reject) => { const request = database.transaction('documents').objectStore('documents').get(`${user}:${board}`); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    database.close()
    return { first: first.elements.length, second: second.elements.length, stored: stored.elements.length, legacy: localStorage.getItem(key) }
  })
  expect(result.first).toBe(1)
  expect(result.second).toBe(1)
  expect(result.stored).toBe(1)
  expect(result.legacy).toContain('old-1')
})

test('failed migration keeps legacy data and a retry succeeds', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { indexedBoardStorage } = await import('../src/canvas/indexedStorage')
    const user = crypto.randomUUID(), board = crypto.randomUUID(), key = `collabcanvas-canvas-v1:${user}:${board}`
    localStorage.setItem(key, JSON.stringify({ version: 1, elements: [] }))
    const original = IDBDatabase.prototype.transaction
    let failed = false
    IDBDatabase.prototype.transaction = function (...args) { if (args[1] === 'readwrite') throw new Error('simulated transaction failure'); return original.apply(this, args) }
    try { await indexedBoardStorage.load(user, board) } catch { failed = true }
    IDBDatabase.prototype.transaction = original
    const recovered = await indexedBoardStorage.load(user, board)
    return { failed, recovered: recovered.version, old: localStorage.getItem(key) }
  })
  expect(result.failed).toBe(true)
  expect(result.recovered).toBe(1)
  expect(result.old).toContain('elements')
})

test('invalid IndexedDB records report errors without overwriting data', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { indexedBoardStorage } = await import('../src/canvas/indexedStorage')
    const user = crypto.randomUUID(), board = crypto.randomUUID()
    await indexedBoardStorage.load(user, board)
    const database = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('collabcanvas-preview-v1'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    await new Promise<void>((resolve, reject) => { const transaction = database.transaction('documents', 'readwrite'); transaction.objectStore('documents').put({ version: 1, elements: 'broken' }, `${user}:${board}`); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error) })
    database.close()
    let invalid = ''
    try { await indexedBoardStorage.load(user, board) } catch (error) { invalid = String(error) }
    return invalid
  })
  expect(result).toContain('invalid')
})

test('unavailable IndexedDB reports a recoverable failure', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }))
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { indexedBoardStorage } = await import('../src/canvas/indexedStorage')
    try { await indexedBoardStorage.load('user', 'board'); return 'unexpected success' }
    catch (error) { return String(error) }
  })
  expect(result).toContain('unavailable')
})

test('IndexedDB documents are isolated by user and board', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { indexedBoardStorage } = await import('../src/canvas/indexedStorage')
    const userA = crypto.randomUUID(), userB = crypto.randomUUID(), boardA = crypto.randomUUID(), boardB = crypto.randomUUID()
    const shape = { id: 'a', type: 'shape' as const, shape: 'rectangle' as const, x: 12, y: 10, w: 20, h: 20, stroke: '#111418', fill: '#B7F3D0', width: 2, fontSize: 24, opacity: 1, rotation: 0 }
    await indexedBoardStorage.save(userA, boardA, { version: 1, elements: [shape] })
    await indexedBoardStorage.save(userA, boardB, { version: 1, elements: [] })
    await indexedBoardStorage.save(userB, boardA, { version: 1, elements: [{ ...shape, x: 70 }] })
    return [await indexedBoardStorage.load(userA, boardA), await indexedBoardStorage.load(userA, boardB), await indexedBoardStorage.load(userB, boardA)]
  })
  expect(result[0].elements[0].x).toBe(12)
  expect(result[1].elements).toHaveLength(0)
  expect(result[2].elements[0].x).toBe(70)
})

test('corrupted image blob is rejected', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { indexedBoardStorage } = await import('../src/canvas/indexedStorage')
    await indexedBoardStorage.load('person', 'board')
    const database = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('collabcanvas-preview-v1'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    await new Promise<void>((resolve, reject) => { const transaction = database.transaction('images', 'readwrite'); transaction.objectStore('images').put('broken', 'person:board:asset'); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error) })
    database.close()
    try { await indexedBoardStorage.getImage('person', 'board', 'asset'); return 'unexpected success' }
    catch (error) { return String(error) }
  })
  expect(result).toContain('corrupted')
})

test('history keeps unrelated remote changes and invalidates conflicting commands', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { createHistory, commit, applyRemote, undo, redo } = await import('../src/canvas/history')
    const shape = (id: string, x: number) => ({ id, type: 'shape' as const, shape: 'rectangle' as const,
      x, y: 0, w: 20, h: 20, stroke: '#111418', fill: '#B7F3D0', width: 2, fontSize: 24, opacity: 1, rotation: 0 })
    const a = shape('a', 0), b = shape('b', 0)
    let history = createHistory({ version: 1, elements: [a, b] })
    history = commit(history, { version: 1, elements: [shape('a', 10), b] }, 'local')
    history = applyRemote(history, { version: 1, elements: [shape('a', 10), shape('b', 30)] })
    const undone = undo(history)
    const redone = redo(undone)
    const conflict = applyRemote(history, { version: 1, elements: [shape('a', 50), shape('b', 30)] })
    const afterNewEdit = commit(undone, { version: 1, elements: [a, shape('b', 31)] }, 'local')
    return { undo: undone.present.elements.map(element => element.x), redo: redone.present.elements.map(element => element.x),
      conflictPast: conflict.past.length, conflictX: conflict.present.elements[0].x, redoCleared: afterNewEdit.future.length }
  })
  expect(result.undo).toEqual([0, 30])
  expect(result.redo).toEqual([10, 30])
  expect(result.conflictPast).toBe(0)
  expect(result.conflictX).toBe(50)
  expect(result.redoCleared).toBe(0)
})

test('mock presence emits deterministic online, idle and offline states', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { MockCollaboration } = await import('../src/canvas/collaboration')
    const board = { id: 'board', ownerName: 'Owner', collaborators: ['Maya', 'Leo'], role: 'owner' } as ConstructorParameters<typeof MockCollaboration>[0]
    const adapter = new MockCollaboration(board, { id: 'local', name: 'Owner' })
    const events: string[] = []
    const cursors: { x?: number; y?: number }[] = []
    const unsubscribe = adapter.subscribeEvents(event => { events.push(event.type); if (event.type === 'cursor.moved') cursors.push({ x: event.x, y: event.y }) })
    const first = adapter.snapshot().participants.map(participant => participant.presence)
    for (let index = 0; index < 9; index++) adapter.advance()
    const ninth = adapter.snapshot().participants.map(participant => participant.presence)
    adapter.invite('Alex', 'viewer'); adapter.remove(adapter.snapshot().participants.find(person => person.name === 'Alex')!.id)
    unsubscribe()
    return { first, ninth, events, cursors }
  })
  expect(result.first).toContain('idle')
  expect(result.ninth).toContain('offline')
  expect(result.events).toContain('participant.presence')
  expect(result.events).toContain('cursor.moved')
  expect(result.events).toContain('participant.joined')
  expect(result.events).toContain('participant.left')
  expect(result.cursors.length).toBeGreaterThan(0)
  expect(result.cursors.every(cursor => Number.isFinite(cursor.x) && Number.isFinite(cursor.y))).toBe(true)
})

test('mock adapter refuses participant management for editor and viewer', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { MockCollaboration } = await import('../src/canvas/collaboration')
    return (['editor', 'viewer'] as const).map(role => {
      const board = { id: role, ownerName: 'Owner', collaborators: ['Maya'], role } as ConstructorParameters<typeof MockCollaboration>[0]
      const adapter = new MockCollaboration(board, { id: 'local', name: 'Guest' })
      try { adapter.invite('Alex', 'viewer'); return 'allowed' }
      catch (error) { return String(error) }
    })
  })
  expect(result.every(message => message.includes('Only the board owner'))).toBe(true)
})
