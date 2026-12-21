export type BoardRole = 'owner' | 'editor' | 'viewer'
export type BoardBackground = 'mint' | 'paper' | 'carbon'
export type Board = {
  id: string
  title: string
  description: string
  ownerId: string
  ownerName: string
  role: BoardRole
  collaborators: string[]
  background: BoardBackground
  artwork: 'flow' | 'notes' | 'orbit'
  favorite: boolean
  createdAt: string
  updatedAt: string
  openedAt: string | null
  revision?: number
  members?: { userId: string; name: string; role: 'editor' | 'viewer' }[]
}
export type BoardInput = { title: string; description: string; background: BoardBackground }
export type BoardFilter = 'All boards' | 'Recent boards' | 'My boards' | 'Shared with me' | 'Favorites'
export type BoardSort = 'Recently modified' | 'Alphabetical'
