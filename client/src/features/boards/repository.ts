import type { MockUser } from '../../services/auth'
import { api, json, legacyFixtures } from '../../services/api'
import { boardRepository as legacy } from './legacyRepository'
import type { Board, BoardFilter, BoardInput, BoardSort } from './types'

type ServerBoard = Omit<Board, 'artwork' | 'collaborators'> & { members: { userId: string; name: string; role: 'editor' | 'viewer' }[]; revision: number }
const mapBoard = (b: ServerBoard): Board => ({ ...b, artwork: b.background === 'carbon' ? 'orbit' : b.background === 'paper' ? 'notes' : 'flow',
  collaborators: b.members.map(m => m.name), members: b.members, revision: b.revision })
const path = (id: string) => '/api/v1/boards/' + encodeURIComponent(id)
async function result(request: Promise<{ board: ServerBoard }>) { return mapBoard((await request).board) }
export const boardRepository = {
  async getBoards(user: MockUser) {
    if (legacyFixtures) return legacy.getBoards(user)
    const boards: Board[] = []
    for (let page = 1; ; page++) {
      const response = await api<{ boards: ServerBoard[]; total: number }>('/api/v1/boards?page=' + page + '&limit=100')
      boards.push(...response.boards.map(mapBoard))
      if (boards.length >= response.total || !response.boards.length) return boards
    }
  },
  async getBoardById(user: MockUser, id: string) {
    if (legacyFixtures) return legacy.getBoardById(user, id)
    return result(api(path(id)))
  },
  async createBoard(user: MockUser, input: BoardInput) {
    return legacyFixtures ? legacy.createBoard(user, input) : result(api('/api/v1/boards', json('POST', input)))
  },
  async renameBoard(user: MockUser, id: string, title: string) {
    return legacyFixtures ? legacy.renameBoard(user, id, title) : result(api(path(id), json('PATCH', { title })))
  },
  async deleteBoard(user: MockUser, id: string) {
    if (legacyFixtures) return legacy.deleteBoard(user, id)
    await api(path(id), json('DELETE'))
  },
  async duplicateBoard(user: MockUser, id: string) {
    return legacyFixtures ? legacy.duplicateBoard(user, id) : result(api(path(id) + '/duplicate', json('POST', {})))
  },
  async toggleFavorite(user: MockUser, id: string, favorite: boolean) {
    if (legacyFixtures) return legacy.toggleFavorite(user, id)
    await api(path(id) + '/preference', json('PATCH', { favorite }))
  },
  async markOpened(user: MockUser, id: string) {
    if (legacyFixtures) return legacy.markOpened(user, id)
    await api(path(id) + '/preference', json('PATCH', { opened: true }))
  },
  searchBoards(boards: Board[], query: string, filter: BoardFilter, sort: BoardSort) {
    const q = query.trim().toLocaleLowerCase()
    return boards.filter(b => [b.title, b.description, b.ownerName].some(s => s.toLocaleLowerCase().includes(q)) &&
      (filter === 'All boards' || (filter === 'Recent boards' && !!b.openedAt)
        || (filter === 'My boards' && b.role === 'owner') || (filter === 'Shared with me' && b.role !== 'owner')
        || (filter === 'Favorites' && b.favorite)))
      .sort((a, b) => sort === 'Alphabetical' ? a.title.localeCompare(b.title)
        : filter === 'Recent boards' ? Date.parse(b.openedAt ?? '') - Date.parse(a.openedAt ?? '')
        : Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  },
}
export const boardApiPath = path
