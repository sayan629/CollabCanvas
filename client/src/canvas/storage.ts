import { emptyDocument, validDocument, type Document } from './model'

export interface CanvasStorage {
  load(userId: string, boardId: string): Document
  save(userId: string, boardId: string, doc: Document): void
}
const key = (userId: string, boardId: string) => `collabcanvas-canvas-v1:${userId}:${boardId}`
export const localCanvasStorage: CanvasStorage = {
  load(userId, boardId) {
    const raw = localStorage.getItem(key(userId, boardId))
    if (!raw) return emptyDocument()
    let value: unknown
    try { value = JSON.parse(raw) } catch { throw new Error('Canvas data could not be read. The saved data was preserved.') }
    if (!validDocument(value)) throw new Error('Canvas data is invalid. The saved data was preserved.')
    return value
  },
  save(userId, boardId, doc) {
    if (!validDocument(doc)) throw new Error('Canvas data is invalid.')
    try { localStorage.setItem(key(userId, boardId), JSON.stringify(doc)) }
    catch { throw new Error('Canvas could not be saved in this browser.') }
  },
}
