import type { BoardRole } from './types'

export function boardPermissions(role: BoardRole) {
  return {
    rename: role === 'owner',
    delete: role === 'owner',
    duplicate: role === 'owner' || role === 'editor',
    favorite: true,
    editCanvas: role === 'owner' || role === 'editor',
    manageParticipants: role === 'owner',
    viewParticipants: true,
  }
}
