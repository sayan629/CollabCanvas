import type { MockUser } from '../../services/auth'
import type { Board, BoardFilter, BoardInput, BoardSort } from './types'
import { boardPermissions } from './permissions'

export interface BoardRepository {
  getBoards(user: MockUser): Board[]
  getBoardById(user: MockUser, id: string): Board | undefined
  createBoard(user: MockUser, input: BoardInput): Board
  updateBoard(user: MockUser, id: string, input: BoardInput): Board
  renameBoard(user: MockUser, id: string, title: string): Board
  deleteBoard(user: MockUser, id: string): void
  duplicateBoard(user: MockUser, id: string): Board
  toggleFavorite(user: MockUser, id: string): Board
  markOpened(user: MockUser, id: string): void
  searchBoards(boards: Board[], query: string, filter: BoardFilter, sort: BoardSort): Board[]
}

const key = (user: MockUser) => 'collabcanvas-boards-v1:' + user.id
const backgrounds = ['mint', 'paper', 'carbon']
const artworks = ['flow', 'notes', 'orbit']
const roles = ['owner', 'editor', 'viewer']
const validDate = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
function validBoard(value: unknown, user: MockUser): value is Board {
  if (!value || typeof value !== 'object') return false
  const b = value as Record<string, unknown>
  return typeof b.id === 'string' && !!b.id && typeof b.title === 'string' && !!b.title.trim()
    && typeof b.description === 'string' && typeof b.ownerId === 'string' && typeof b.ownerName === 'string'
    && roles.includes(String(b.role)) && (b.role !== 'owner' || b.ownerId === user.id)
    && backgrounds.includes(String(b.background)) && artworks.includes(String(b.artwork))
    && typeof b.favorite === 'boolean' && Array.isArray(b.collaborators) && b.collaborators.every(c => typeof c === 'string')
    && validDate(b.createdAt) && validDate(b.updatedAt) && (b.openedAt === null || validDate(b.openedAt))
}
function seed(user: MockUser): Board[] {
  const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString()
  const base = { createdAt: ago(12), openedAt: null, favorite: false }
  return [
    { ...base, id: crypto.randomUUID(), title: 'Product vision', description: 'Ideas and priorities for the next release.', ownerId: user.id, ownerName: user.name, role: 'owner', collaborators: ['Maya Chen', 'Leo Park'], background: 'mint', artwork: 'flow', updatedAt: ago(0), openedAt: ago(0), favorite: true },
    { ...base, id: crypto.randomUUID(), title: 'Research notes', description: 'Interview themes and customer insights.', ownerId: user.id, ownerName: user.name, role: 'owner', collaborators: ['Maya Chen'], background: 'paper', artwork: 'notes', updatedAt: ago(1) },
    { ...base, id: crypto.randomUUID(), title: 'Launch planning', description: 'Shared roadmap and launch milestones.', ownerId: 'sample-sam', ownerName: 'Sam Rivera', role: 'editor', collaborators: [user.name, 'Leo Park'], background: 'carbon', artwork: 'orbit', updatedAt: ago(2), openedAt: ago(2) },
    { ...base, id: crypto.randomUUID(), title: 'Brand exploration', description: 'Visual references from the design team.', ownerId: 'sample-ivy', ownerName: 'Ivy Morgan', role: 'viewer', collaborators: [user.name], background: 'mint', artwork: 'notes', updatedAt: ago(4) },
  ]
}
function save(user: MockUser, boards: Board[]) {
  try { localStorage.setItem(key(user), JSON.stringify(boards)) }
  catch { throw new Error('Unable to save boards in this browser. Check your storage settings.') }
}
function load(user: MockUser): Board[] {
  const raw = localStorage.getItem(key(user))
  if (raw === null) { const boards = seed(user); save(user, boards); return boards }
  let data: unknown
  try { data = JSON.parse(raw) } catch { throw new Error('Saved boards could not be read. Your local data has been preserved.') }
  if (!Array.isArray(data) || !data.every(b => validBoard(b, user)) || new Set(data.map(b => b.id)).size !== data.length) {
    throw new Error('Saved boards are invalid. Your local data has been preserved.')
  }
  return data
}
function find(user: MockUser, id: string) {
  const board = load(user).find(b => b.id === id)
  if (!board) throw new Error('Board not found.')
  return board
}
function validate(input: BoardInput): BoardInput {
  const title = input.title.trim()
  if (!title || title.length > 100) throw new Error('Enter a board name of 1–100 characters.')
  if (input.description.length > 500 || !backgrounds.includes(input.background)) throw new Error('Check the board details.')
  return { ...input, title, description: input.description.trim() }
}
function update(user: MockUser, id: string, change: (board: Board) => Board) {
  const boards = load(user)
  const index = boards.findIndex(b => b.id === id)
  if (index < 0) throw new Error('Board not found.')
  const changed = change(boards[index])
  boards[index] = changed
  save(user, boards)
  return changed
}
function requirePermission(allowed: boolean) {
  if (!allowed) throw new Error('Your role does not allow this action.')
}
export const boardRepository: BoardRepository = {
  getBoards: load,
  getBoardById: (user, id) => load(user).find(b => b.id === id),
  createBoard(user, input) {
    const fields = validate(input), boards = load(user), now = new Date().toISOString()
    const board: Board = { ...fields, id: crypto.randomUUID(), ownerId: user.id, ownerName: user.name, role: 'owner',
      collaborators: [], artwork: 'flow', favorite: false, createdAt: now, updatedAt: now, openedAt: now }
    if (boards.some(b => b.id === board.id)) throw new Error('Please try creating the board again.')
    save(user, [board, ...boards]); return board
  },
  updateBoard(user, id, input) {
    const fields = validate(input)
    return update(user, id, b => {
      requirePermission(boardPermissions(b.role).rename)
      return { ...b, ...fields, updatedAt: new Date().toISOString() }
    })
  },
  renameBoard(user, id, title) {
    const b = find(user, id)
    return this.updateBoard(user, id, { title, description: b.description, background: b.background })
  },
  deleteBoard(user, id) {
    const boards = load(user), board = boards.find(b => b.id === id)
    if (!board) throw new Error('Board not found.')
    requirePermission(boardPermissions(board.role).delete)
    save(user, boards.filter(b => b.id !== id))
  },
  duplicateBoard(user, id) {
    const boards = load(user), source = boards.find(b => b.id === id)
    if (!source) throw new Error('Board not found.')
    requirePermission(boardPermissions(source.role).duplicate)
    const now = new Date().toISOString()
    const copy: Board = { ...structuredClone(source), id: crypto.randomUUID(), title: (source.title.slice(0, 93) + ' (copy)'),
      ownerId: user.id, ownerName: user.name, role: 'owner', collaborators: [], favorite: false, createdAt: now, updatedAt: now, openedAt: now }
    if (boards.some(b => b.id === copy.id)) throw new Error('Please try duplicating the board again.')
    save(user, [copy, ...boards]); return copy
  },
  toggleFavorite: (user, id) => update(user, id, b => ({ ...b, favorite: !b.favorite })),
  markOpened: (user, id) => { update(user, id, b => ({ ...b, openedAt: new Date().toISOString() })) },
  searchBoards(boards, query, filter, sort) {
    const q = query.trim().toLocaleLowerCase()
    return boards.filter(b => {
      const matches = [b.title, b.description, b.ownerName].some(s => s.toLocaleLowerCase().includes(q))
      return matches && (filter === 'All boards' || (filter === 'Recent boards' && !!b.openedAt)
        || (filter === 'My boards' && b.role === 'owner') || (filter === 'Shared with me' && b.role !== 'owner')
        || (filter === 'Favorites' && b.favorite))
    }).sort((a, b) => sort === 'Alphabetical' ? a.title.localeCompare(b.title)
      : filter === 'Recent boards' ? Date.parse(b.openedAt ?? '') - Date.parse(a.openedAt ?? '')
      : Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  },
}
