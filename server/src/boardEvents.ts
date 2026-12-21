import type { ElementOperation } from './boardValidation.js'

export type BoardEvent =
  | { type: 'mutation'; boardId: string; actorId: string; operationId: string; revision: number; operations: ElementOperation[] }
  | { type: 'changed'; boardId: string }
  | { type: 'member'; boardId: string; userId: string; role: 'editor' | 'viewer' | null }
  | { type: 'deleted'; boardId: string }

const queues = new Map<string, Promise<void>>()
const listeners = new Set<(event: BoardEvent) => void>()
export async function withBoardLock<T>(id: string, work: () => Promise<T>): Promise<T> {
  const key = id.toLowerCase()
  const previous = queues.get(key) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>(resolve => { release = resolve })
  queues.set(key, current)
  await previous
  try { return await work() } finally {
    release()
    if (queues.get(key) === current) queues.delete(key)
  }
}
export function onBoardEvent(listener: (event: BoardEvent) => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function publishBoardEvent(event: BoardEvent) {
  for (const listener of listeners) {
    try { listener(event) } catch { console.error('Collaboration event delivery failed.') }
  }
}
