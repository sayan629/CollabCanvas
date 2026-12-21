import type { Document, Element } from './model'

export type Origin = 'local' | 'remote' | 'system'
export type Change = { id: string; before?: Element; after?: Element }
export type Command = { id: string; origin: Origin; changes: Change[]; targetIds: string[] }
export type History = { past: Command[]; present: Document; future: Command[] }
export const createHistory = (present: Document): History => ({ past: [], present, future: [] })

function diff(before: Document, after: Document): Change[] {
  const old = new Map(before.elements.map(element => [element.id, element]))
  const next = new Map(after.elements.map(element => [element.id, element]))
  return [...new Set([...old.keys(), ...next.keys()])].flatMap(id => {
    const previous = old.get(id), current = next.get(id)
    return same(previous, current) ? [] : [{ id, before: previous, after: current }]
  })
}
function same(a?: Element, b?: Element) {
  if (!a || !b) return a === b
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof Element)[]
  return keys.every(key => JSON.stringify(a[key]) === JSON.stringify(b[key]))
}
function patch(document: Document, changes: Change[], side: 'before' | 'after'): Document {
  const updates = new Map(changes.map(change => [change.id, change[side]]))
  const elements = document.elements.flatMap(element => updates.has(element.id)
    ? updates.get(element.id) ? [updates.get(element.id)!] : [] : [element])
  for (const change of changes) {
    const replacement = change[side]
    if (replacement && !document.elements.some(element => element.id === change.id)) elements.push(replacement)
  }
  return { ...document, elements }
}
export function commit(history: History, next: Document, origin: Origin = 'local'): History {
  const changes = diff(history.present, next)
  if (!changes.length) return history
  if (origin !== 'local') return { ...history, present: next }
  const command: Command = { id: crypto.randomUUID(), origin, changes, targetIds: changes.map(change => change.id) }
  return { past: [...history.past.slice(-49), command], present: next, future: [] }
}
export function applyRemote(history: History, next: Document): History {
  const changedIds = new Set(diff(history.present, next).map(change => change.id))
  const valid = (command: Command) => command.targetIds.every(id => !changedIds.has(id))
  return { past: history.past.filter(valid), present: next, future: history.future.filter(valid) }
}
export function undo(history: History): History {
  const command = history.past.at(-1)
  if (!command) return history
  return { past: history.past.slice(0, -1), present: patch(history.present, command.changes, 'before'), future: [command, ...history.future] }
}
export function redo(history: History): History {
  const command = history.future[0]
  if (!command) return history
  return { past: [...history.past, command], present: patch(history.present, command.changes, 'after'), future: history.future.slice(1) }
}
