import { emptyDocument, validDocument, type Document } from './model'

export interface BoardDocumentRepository {
  load(userId: string, boardId: string): Promise<Document>
  save(userId: string, boardId: string, document: Document): Promise<void>
  putImage(userId: string, boardId: string, assetId: string, blob: Blob): Promise<void>
  getImage(userId: string, boardId: string, assetId: string): Promise<Blob | undefined>
}
const databaseName = 'collabcanvas-preview-v1'
const legacyKey = (userId: string, boardId: string) => `collabcanvas-canvas-v1:${userId}:${boardId}`
const documentKey = (userId: string, boardId: string) => `${userId}:${boardId}`
const assetKey = (userId: string, boardId: string, assetId: string) => `${userId}:${boardId}:${assetId}`
let databasePromise: Promise<IDBDatabase> | undefined
function database() {
  if (!databasePromise) databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB is unavailable in this browser.')); return }
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('documents')) db.createObjectStore('documents')
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images')
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); databasePromise = undefined }
      resolve(request.result)
    }
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not open.'))
    request.onblocked = () => reject(new Error('IndexedDB upgrade is blocked by another tab.'))
  }).catch(error => { databasePromise = undefined; throw error })
  return databasePromise!
}
function read<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly')
    const request = transaction.objectStore(storeName).get(key)
    request.onsuccess = () => resolve(request.result as T | undefined)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB read failed.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB read was interrupted.'))
  })
}
function write(db: IDBDatabase, storeName: string, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).put(value, key)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB write failed.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB write was interrupted.'))
  })
}
function insertIfMissing(db: IDBDatabase, key: string, candidate: Document): Promise<Document> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('documents', 'readwrite')
    const store = transaction.objectStore('documents')
    let result = candidate
    const request = store.get(key)
    request.onsuccess = () => {
      if (request.result) result = request.result as Document
      else store.put(candidate, key)
    }
    transaction.oncomplete = () => resolve(result)
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB initialization failed.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB initialization was interrupted.'))
  })
}
const pending = new Map<string, Promise<unknown>>()
function serialized<T>(key: string, work: () => Promise<T>): Promise<T> {
  const previous = pending.get(key) ?? Promise.resolve()
  const current = previous.catch(() => undefined).then(work)
  pending.set(key, current)
  void current.finally(() => { if (pending.get(key) === current) pending.delete(key) }).catch(() => undefined)
  return current
}
function legacyDocument(userId: string, boardId: string) {
  const raw = localStorage.getItem(legacyKey(userId, boardId))
  if (!raw) return undefined
  let document: unknown
  try { document = JSON.parse(raw) } catch { throw new Error('Legacy canvas data could not be read. It was preserved for recovery.') }
  if (!validDocument(document)) throw new Error('Legacy canvas data is invalid. It was preserved for recovery.')
  return document
}
export const indexedBoardStorage: BoardDocumentRepository = {
  async load(userId, boardId) {
    const old = legacyDocument(userId, boardId)
    const db = await database()
    const key = documentKey(userId, boardId)
    if (pending.has(key)) await pending.get(key)!.catch(() => undefined)
    const saved = await read<Document>(db, 'documents', key)
    if (saved) {
      if (!validDocument(saved)) throw new Error('IndexedDB canvas data is invalid. It was preserved for recovery.')
      return saved
    }
    if (old) {
      const verified = await serialized(key, () => insertIfMissing(db, key, old))
      if (!validDocument(verified)) throw new Error('Canvas migration could not be verified. Legacy data was preserved.')
      return verified
    }
    const document = await serialized(key, () => insertIfMissing(db, key, emptyDocument()))
    if (!validDocument(document)) throw new Error('IndexedDB canvas data is invalid. It was preserved for recovery.')
    try { localStorage.setItem(legacyKey(userId, boardId), JSON.stringify(document)) }
    catch { /* IndexedDB is authoritative; legacy mirror is best effort. */ }
    return document
  },
  async save(userId, boardId, document) {
    if (!validDocument(document)) throw new Error('Canvas data is invalid and was not saved.')
    const db = await database(), key = documentKey(userId, boardId)
    await serialized(key, () => write(db, 'documents', key, document))
    try { localStorage.setItem(legacyKey(userId, boardId), JSON.stringify(document)) }
    catch { /* IndexedDB is authoritative; legacy mirror is best effort. */ }
  },
  async putImage(userId, boardId, assetId, blob) {
    const db = await database()
    await write(db, 'images', assetKey(userId, boardId, assetId), blob)
  },
  async getImage(userId, boardId, assetId) {
    const db = await database()
    const blob = await read<Blob>(db, 'images', assetKey(userId, boardId, assetId))
    if (blob && !(blob instanceof Blob)) throw new Error('Stored image data is corrupted.')
    return blob
  },
}
