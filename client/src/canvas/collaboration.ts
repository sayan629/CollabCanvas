import type { Board } from '../features/boards/types'
import { boardPermissions } from '../features/boards/permissions'

export type Presence = 'online' | 'idle' | 'offline'
export type Participant = { id: string; name: string; role: 'owner' | 'editor' | 'viewer'; presence: Presence; color: string; x: number; y: number; local?: boolean }
export type Notice = { id: string; text: string; at: string; read: boolean }
export type CollaborationSnapshot = { participants: Participant[]; notices: Notice[]; tick: number }
export type CollaborationEvent = { type: 'participant.joined' | 'participant.left' | 'participant.role' | 'participant.presence' | 'cursor.moved' | 'object.changed'; boardId: string; actorId: string; operationId: string; targetId?: string; deltaX?: number; deltaY?: number; x?: number; y?: number; presence?: Presence; role?: Participant['role'] }
export interface CollaborationAdapter {
  snapshot(): CollaborationSnapshot
  subscribe(listener: () => void): () => void
  subscribeEvents(listener: (event: CollaborationEvent) => void): () => void
  advance(): void
  invite(name: string, role: 'editor' | 'viewer'): void
  changeRole(id: string, role: 'editor' | 'viewer'): void
  remove(id: string): void
  markRead(id?: string): void
  recordActivity(text: string): void
  simulateRemoteChange(targetId?: string): void
}
const colors = ['#ac61de', '#ed7954', '#2589bb', '#997b21']
export class MockCollaboration implements CollaborationAdapter {
  private listeners = new Set<() => void>()
  private eventListeners = new Set<(event: CollaborationEvent) => void>()
  private state: CollaborationSnapshot
  private boardId: string
  private canManage: boolean
  constructor(board: Board, localUser: { id: string; name: string }) {
    this.boardId = board.id
    this.canManage = boardPermissions(board.role).manageParticipants
    const names = [board.ownerName, localUser.name, ...board.collaborators]
    const unique = names.filter((name, index) => names.findIndex(other => other.toLowerCase() === name.toLowerCase()) === index)
    this.state = { tick: 0, notices: [], participants: unique.map((name, index) => ({
      id: name === localUser.name ? localUser.id : `demo-${index}`, name,
      role: name === board.ownerName ? 'owner' : name === localUser.name ? board.role : index % 2 ? 'editor' : 'viewer',
      presence: index % 3 ? 'idle' : 'online', local: name === localUser.name,
      color: colors[index % colors.length], x: 140 + index * 180, y: 120 + index * 110,
    })) }
  }
  snapshot() { return this.state }
  subscribe(listener: () => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  subscribeEvents(listener: (event: CollaborationEvent) => void) { this.eventListeners.add(listener); return () => { this.eventListeners.delete(listener) } }
  private publish() { this.state = { ...this.state }; this.listeners.forEach(listener => listener()) }
  private emit(type: CollaborationEvent['type'], detail: Partial<CollaborationEvent> = {}) {
    const event: CollaborationEvent = { type, boardId: this.boardId, actorId: this.state.participants.find(person => !person.local)?.id ?? 'demo-remote', operationId: crypto.randomUUID(), ...detail }
    this.eventListeners.forEach(listener => listener(event))
  }
  private notify(text: string) { this.state.notices = [{ id: crypto.randomUUID(), text, at: new Date().toISOString(), read: false }, ...this.state.notices].slice(0, 30) }
  advance() {
    const before = this.state.participants.map(participant => participant.presence)
    this.state.tick++
    const step = this.state.tick
    this.state.participants = this.state.participants.map((participant, index) => participant.local ? participant : ({ ...participant,
      presence: step % 9 === 0 && index === 1 ? 'offline' : step % 6 === 0 && index === 0 ? 'idle' : 'online',
      x: 140 + index * 180 + Math.sin(step * .55 + index) * 48,
      y: 120 + index * 110 + Math.cos(step * .48 + index) * 36 }))
    this.publish()
    for (const participant of this.state.participants.filter(person => !person.local))
      this.emit('cursor.moved', { actorId: participant.id, x: participant.x, y: participant.y })
    this.state.participants.forEach((participant, index) => {
      if (participant.presence !== before[index]) this.emit('participant.presence', { actorId: participant.id, presence: participant.presence })
    })
  }
  invite(name: string, role: 'editor' | 'viewer') {
    if (!this.canManage) throw new Error('Only the board owner can manage demo participants.')
    const clean = name.trim()
    if (!clean) throw new Error('Enter a participant name or email.')
    if (this.state.participants.some(participant => participant.name.toLowerCase() === clean.toLowerCase())) throw new Error('This demo participant is already listed.')
    this.state.participants = [...this.state.participants, { id: crypto.randomUUID(), name: clean, role, presence: 'online',
      color: colors[this.state.participants.length % colors.length], x: 200, y: 180 }]
    this.notify(`${clean} joined the demo board.`); this.publish()
    this.emit('participant.joined', { actorId: this.state.participants.at(-1)!.id, role })
  }
  changeRole(id: string, role: 'editor' | 'viewer') {
    if (!this.canManage) throw new Error('Only the board owner can manage demo participants.')
    const participant = this.state.participants.find(item => item.id === id)
    if (!participant || participant.local || participant.role === 'owner') throw new Error('This participant role cannot be changed.')
    this.state.participants = this.state.participants.map(item => item.id === id ? { ...item, role } : item)
    this.notify(`${participant.name} is now a demo ${role}.`); this.publish()
    this.emit('participant.role', { actorId: participant.id, role })
  }
  remove(id: string) {
    if (!this.canManage) throw new Error('Only the board owner can manage demo participants.')
    const participant = this.state.participants.find(item => item.id === id)
    if (!participant || participant.local || participant.role === 'owner') return
    this.state.participants = this.state.participants.filter(item => item.id !== id)
    this.notify(`${participant.name} left the demo board.`); this.publish()
    this.emit('participant.left', { actorId: participant.id })
  }
  markRead(id?: string) {
    this.state.notices = this.state.notices.map(notice => !id || notice.id === id ? { ...notice, read: true } : notice)
    this.publish()
  }
  recordActivity(text: string) { this.notify(text); this.publish() }
  simulateRemoteChange(targetId?: string) {
    if (targetId) { this.emit('object.changed', { targetId, deltaX: 12, deltaY: 0 }); this.recordActivity('Demo collaborator changed an object.') }
    else this.recordActivity('Demo collaborator moved a cursor.')
  }
}
