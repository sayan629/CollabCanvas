import mongoose, { type ClientSession, type HydratedDocument } from 'mongoose'
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { Board, BoardElement, BoardJoinSession, Invitation, MutationReceipt, type BoardRecord, type Role } from './boardModels.js'
import { ApiError } from './http.js'
import { elementData, bulkMutation, objectId, type ElementOperation, listQuery, boardCreate, boardPatch, invitationCreate } from './boardValidation.js'
import type { z } from 'zod'
import { withBoardLock, publishBoardEvent } from './boardEvents.js'
import { linkImage, unlinkImage, unlinkBoardImages } from './imageReferences.js'
import { markMutation } from './mutationTiming.js'

type BoardDoc = HydratedDocument<BoardRecord>
const missing = () => new ApiError(404, 'NOT_FOUND', 'Board or resource not found.')
const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Your role does not allow this action.')
const conflict = (message: string) => new ApiError(409, 'CONFLICT', message)
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const joinLifetime = 60 * 60 * 1000
const invalidCode = () => new ApiError(404, 'INVALID_JOIN_CODE', 'This code is invalid or has expired.')
async function startJoinSession(id: string, actor: string, onlyIfMissing = false) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const code = String(randomInt(10000)).padStart(4, '0')
    try {
      return await transaction(async session => {
        const { board } = await access(id, actor, ['owner'], session)
        const existing = await BoardJoinSession.findOne({ boardId: id, expiresAt: { $gt: new Date() } }).select('+code').session(session)
        if (onlyIfMissing && existing) return { code: existing.code, expiresAt: existing.expiresAt, removed: [] as string[] }
        if (existing?.code === code) return null
        await BoardJoinSession.deleteMany({ boardId: { $ne: id }, expiresAt: { $lte: new Date() } }, { session })
        const removed = board.members.filter(m => m.sessionId).map(m => m.userId)
        board.members = board.members.filter(m => !m.sessionId)
        if (removed.length) await touch(board, session)
        const expiresAt = new Date(Date.now() + joinLifetime)
        await BoardJoinSession.findOneAndUpdate({ boardId: id }, { code, expiresAt, sessionId: randomUUID() },
          { upsert: true, session, returnDocument: 'after' })
        return { code, expiresAt, removed }
      }).then(result => {
        if (!result) throw Object.assign(new Error('Retry code allocation'), { code: 11000 })
        return result
      })
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) continue
      throw error
    }
  }
  throw new ApiError(503, 'CODE_UNAVAILABLE', 'Could not allocate a code. Please try again.')
}
export function boardRole(board: Pick<BoardRecord, 'ownerId' | 'members'>, actorId: string): Role | null {
  if (board.ownerId === actorId) return 'owner'
  return board.members.find(member => member.userId === actorId && (!member.expiresAt || member.expiresAt.getTime() > Date.now()))?.role ?? null
}
export function requireRole(board: Pick<BoardRecord, 'ownerId' | 'members'>, actorId: string, allowed: Role[]): Role {
  const role = boardRole(board, actorId)
  if (!role) throw missing()
  if (!allowed.includes(role)) throw forbidden()
  return role
}
const everyone: Role[] = ['owner', 'editor', 'viewer']
const writers: Role[] = ['owner', 'editor']
async function transaction<T>(work: (session: ClientSession) => Promise<T>, measure = false): Promise<T> {
  const session = await mongoose.startSession()
  try {
    let result!: T
    const start = performance.now()
    let workDone = start
    await session.withTransaction(async () => { result = await work(session); workDone = performance.now() }, {
      readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' },
    })
    if (measure && process.env.NODE_ENV === 'test' && process.env.COLLABCANVAS_MEASURE === '1')
      console.log('MUTATION_DB_TIMING ' + JSON.stringify({ workMs: workDone - start, commitMs: performance.now() - workDone }))
    return result
  } finally { await session.endSession() }
}
async function access(id: string, actor: string, allowed: Role[], session?: ClientSession) {
  const board = await Board.findById(id).session(session ?? null)
  if (!board) throw missing()
  const role = requireRole(board, actor, allowed)
  return { board, role }
}
function present(board: BoardDoc, role: Role) {
  return {
    id: board._id.toString(), title: board.title, description: board.description, ownerId: board.ownerId,
    visibility: board.visibility, background: board.background, role, revision: board.revision,
    members: board.members.filter(m => !m.expiresAt || m.expiresAt.getTime() > Date.now()).map(({ userId, role, joinedAt }) => ({ userId, role, joinedAt })),
    createdAt: board.createdAt, updatedAt: board.updatedAt,
  }
}
async function touch(board: BoardDoc, session: ClientSession) {
  board.revision++
  await board.save({ session })
}
function elementView(element: { elementId: string; data: unknown; createdBy: string; updatedBy: string }) {
  return { id: element.elementId, data: element.data, createdBy: element.createdBy, updatedBy: element.updatedBy }
}
const boardOperations = {
  async create(actor: string, input: z.infer<typeof boardCreate>) {
    const board = await Board.create({ ...input, ownerId: actor })
    return present(board, 'owner')
  },
  async list(actor: string, query: z.infer<typeof listQuery>) {
    const activeMember = { members: { $elemMatch: { userId: actor, $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }] } } }
    const membership = query.scope === 'owned' ? { ownerId: actor }
      : query.scope === 'shared' ? activeMember
      : { $or: [{ ownerId: actor }, activeMember] }
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const filter = { ...membership, ...(query.q ? { $and: [{ $or: [
      { title: { $regex: escaped, $options: 'i' } }, { description: { $regex: escaped, $options: 'i' } },
    ] }] } : {}) }
    const [boards, total] = await Promise.all([
      Board.find(filter).sort({ updatedAt: -1, _id: -1 }).skip((query.page - 1) * query.limit).limit(query.limit),
      Board.countDocuments(filter),
    ])
    return { boards: boards.map(b => present(b, boardRole(b, actor)!)), page: query.page, limit: query.limit, total }
  },
  async get(id: string, actor: string) {
    const { board, role } = await access(id, actor, everyone)
    return { ...present(board, role), accessExpiresAt: role === 'owner' ? undefined : board.members.find(m => m.userId === actor)?.expiresAt }
  },
  async update(id: string, actor: string, input: z.infer<typeof boardPatch>) {
    return transaction(async session => {
      const { board } = await access(id, actor, ['owner'], session)
      if (input.title !== undefined) board.title = input.title
      if (input.description !== undefined) board.description = input.description
      if (input.background !== undefined) board.background = input.background
      await touch(board, session)
      return present(board, 'owner')
    })
  },
  async remove(id: string, actor: string) {
    return transaction(async session => {
      await access(id, actor, ['owner'], session)
      await unlinkBoardImages(id, session)
      await BoardElement.deleteMany({ boardId: id }, { session })
      await Invitation.deleteMany({ boardId: id }, { session })
      await BoardJoinSession.deleteMany({ boardId: id }, { session })
      await MutationReceipt.deleteMany({ boardId: id }, { session })
      await Board.deleteOne({ _id: id }, { session })
      return { success: true }
    })
  },
  async duplicate(id: string, actor: string) {
    return transaction(async session => {
      const { board } = await access(id, actor, writers, session)
      // Serialize against permission changes and element writes on the source.
      await touch(board, session)
      const [copy] = await Board.create([{
        title: board.title.slice(0, 93) + ' (copy)', description: board.description,
        background: board.background, ownerId: actor,
      }], { session })
      const elements = await BoardElement.find({ boardId: id }).session(session)
      for (const element of elements) await linkImage(copy._id.toString(), element.elementId, element.data, session, id)
      if (elements.length) await BoardElement.insertMany(elements.map(e => ({
        boardId: copy._id.toString(), elementId: e.elementId, data: e.data, createdBy: actor, updatedBy: actor,
      })), { session })
      return present(copy, 'owner')
    })
  },
  async snapshot(id: string, actor: string) {
    return transaction(async session => {
      const { board } = await access(id, actor, everyone, session)
      const elements = await BoardElement.find({ boardId: id }).sort({ createdAt: 1, _id: 1 }).session(session)
      return { revision: board.revision, elements: elements.map(elementView) }
    })
  },
  async recover(id: string, actor: string, operationIds: string[]) {
    return transaction(async session => {
      const { board } = await access(id, actor, everyone, session)
      const elements = await BoardElement.find({ boardId: id }).sort({ createdAt: 1, _id: 1 }).session(session)
      const receipts = await MutationReceipt.find({ boardId: id, actorId: actor, operationId: { $in: operationIds } }).session(session)
      const committed = new Map(receipts.map(receipt => [receipt.operationId, receipt.revision]))
      return {
        revision: board.revision, elements: elements.map(elementView),
        operations: operationIds.map(operationId => committed.has(operationId)
          ? { operationId, status: 'committed' as const, revision: committed.get(operationId)! }
          : { operationId, status: 'unknown' as const }),
      }
    })
  },
  async mutate(id: string, actor: string, input: { operationId: string; revision: number; operations: ElementOperation[] }) {
    markMutation(input.operationId, 'serviceStart')
    id = objectId.parse(id)
    input = bulkMutation.parse(input)
    const fingerprint = hash(JSON.stringify(input))
    return transaction(async session => {
      // Check access and advance the revision in one write. The transaction rolls
      // this back if any element or receipt operation fails.
      const board = await Board.findOneAndUpdate({
        _id: id, revision: input.revision,
        $or: [{ ownerId: actor }, { members: { $elemMatch: { userId: actor, role: 'editor' } } }],
      }, { $inc: { revision: 1 } }, { session, returnDocument: 'after' }).select('revision').lean()
      if (!board) {
        await access(id, actor, writers, session)
        // A committed retry normally carries its original, now stale revision.
        const receipt = await MutationReceipt.findOne({ boardId: id, operationId: input.operationId })
          .select('actorId fingerprint revision').session(session).lean()
        if (receipt) {
          if (receipt.actorId !== actor || receipt.fingerprint !== fingerprint) throw conflict('Operation ID was already used.')
          return { revision: receipt.revision, duplicate: true }
        }
        throw conflict('Board revision is stale. Fetch a new snapshot.')
      }
      markMutation(input.operationId, 'authorized')
      // The unique index rejects reused IDs even when the caller supplies a
      // current revision. Any failure rolls back the revision claim.
      await MutationReceipt.create([{ boardId: id, operationId: input.operationId, actorId: actor, fingerprint, revision: board.revision }], { session })
      markMutation(input.operationId, 'receiptWritten')
      let elementCount = input.operations.some(op => op.type === 'create')
        ? await BoardElement.countDocuments({ boardId: id }).session(session) : 0
      for (let index = 0; index < input.operations.length; index++) {
        const op = input.operations[index]
        if (op.type === 'create') {
          const creates = [op]
          while (input.operations[index + 1]?.type === 'create') {
            const next = input.operations[++index]
            if (next.type === 'create') creates.push(next)
          }
          if (elementCount + creates.length > 10000) throw conflict('Board element limit reached.')
          for (const item of creates) await linkImage(id, item.element.id, item.element.data, session)
          await BoardElement.insertMany(creates.map(item => ({ boardId: id, elementId: item.element.id,
            data: item.element.data, createdBy: actor, updatedBy: actor })), { session })
          elementCount += creates.length
        } else {
          // These fields are independently validated by elementChanges and
          // cannot alter type-specific invariants or image references.
          const common = new Set(['x', 'y', 'w', 'h', 'stroke', 'fill', 'width', 'fontSize', 'opacity', 'rotation'])
          if (op.type === 'update' && Object.entries(op.changes).every(([key, value]) => common.has(key) && value !== undefined)) {
            const fields = Object.fromEntries(Object.entries(op.changes).map(([key, value]) => ['data.' + key, value]))
            const result = await BoardElement.updateOne({ boardId: id, elementId: op.elementId },
              { $set: { ...fields, updatedBy: actor } }, { session })
            if (!result.matchedCount) throw missing()
            continue
          }
          const element = await BoardElement.findOne({ boardId: id, elementId: op.elementId }).session(session)
          if (!element) throw missing()
          if (op.type === 'delete') { await unlinkImage(id, op.elementId, session); await element.deleteOne({ session }); elementCount-- }
          else {
            const updated = elementData.parse({ ...element.data, ...op.changes })
            if (updated.type === 'image' && updated.assetId !== element.data.assetId) {
              await unlinkImage(id, op.elementId, session)
              await linkImage(id, op.elementId, updated, session)
            } else if (updated.type === 'image' && (updated.intrinsicWidth !== element.data.intrinsicWidth || updated.intrinsicHeight !== element.data.intrinsicHeight)) {
              throw new ApiError(400, 'INVALID_IMAGE', 'Image dimensions cannot be changed.')
            }
            element.data = updated
            element.markModified('data')
            element.updatedBy = actor
            await element.save({ session })
          }
        }
      }
      markMutation(input.operationId, 'writesDone')
      return { revision: board.revision, duplicate: false }
    }, true).then(result => {
      markMutation(input.operationId, 'committed')
      return result
    }).catch((error: unknown) => {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000)
        throw conflict('Element or operation ID already exists.')
      throw error
    })
  },
  async invite(id: string, actor: string, input: z.infer<typeof invitationCreate>) {
    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + input.expiresInHours * 3600000)
    return transaction(async session => {
      const { board } = await access(id, actor, ['owner'], session)
      const [invite] = await Invitation.create([{ boardId: id, tokenHash: hash(token), role: input.role, createdBy: actor, expiresAt }], { session })
      await touch(board, session)
      return { id: invite._id.toString(), token, role: input.role, expiresAt }
    })
  },
  async revoke(id: string, actor: string, invitationId: string) {
    return transaction(async session => {
      const { board } = await access(id, actor, ['owner'], session)
      const invite = await Invitation.findOne({ _id: invitationId, boardId: id }).session(session)
      if (!invite) throw missing()
      if (invite.revokedAt) throw conflict('Invitation is already revoked.')
      invite.revokedAt = new Date()
      await invite.save({ session })
      await touch(board, session)
      return { success: true }
    })
  },
  async invitation(token: string, actor: string, accept: boolean) {
    return transaction(async session => {
      const invite = await Invitation.findOne({ tokenHash: hash(token) }).session(session)
      if (!invite || invite.revokedAt || invite.expiresAt.getTime() <= Date.now()) throw new ApiError(404, 'INVALID_INVITATION', 'Invitation is invalid or expired.')
      const board = await Board.findById(invite.boardId).session(session)
      if (!board) throw missing()
      if (!accept) return { title: board.title, role: invite.role, expiresAt: invite.expiresAt,
        boardId: board._id.toString(), currentRole: boardRole(board, actor) }
      if (boardRole(board, actor)) throw conflict('You already have access to this board.')
      board.members = board.members.filter(m => m.userId !== actor)
      board.members.push({ userId: actor, role: invite.role, joinedAt: new Date() })
      await touch(board, session)
      return { board: present(board, invite.role) }
    })
  },
  async member(id: string, actor: string, userId: string, role: 'editor' | 'viewer' | null) {
    return transaction(async session => {
      const { board } = await access(id, actor, ['owner'], session)
      if (userId === board.ownerId) throw forbidden()
      const index = board.members.findIndex(member => member.userId === userId)
      if (index < 0) throw missing()
      if (role) board.members[index].role = role
      else board.members.splice(index, 1)
      await touch(board, session)
      return present(board, 'owner')
    })
  },
}

// All writes affecting room access or revisions share the same ordering as room delivery.
export const boardService = {
  ...boardOperations,
  async create(actor: string, input: z.infer<typeof boardCreate>) {
    const board = await boardOperations.create(actor, input)
    try { await startJoinSession(board.id, actor, true) }
    catch { console.error('Could not initialize board join code; the owner can generate one from Share.') }
    return board
  },
  joinCode(id: string, actor: string, rotate = false) {
    return withBoardLock(id, async () => {
      const result = await startJoinSession(id, actor, !rotate)
      for (const userId of result.removed ?? []) publishBoardEvent({ type: 'member', boardId: id, userId, role: null })
      return { code: result.code, expiresAt: result.expiresAt }
    })
  },
  async joinByCode(code: string, actor: string) {
    const found = await BoardJoinSession.findOne({ code, expiresAt: { $gt: new Date() } })
    if (!found) throw invalidCode()
    return withBoardLock(found.boardId, async () => {
      const result = await transaction(async session => {
        const current = await BoardJoinSession.findOne({ boardId: found.boardId, code, expiresAt: { $gt: new Date() } }).session(session)
        if (!current) throw invalidCode()
        const board = await Board.findById(found.boardId).session(session)
        if (!board) throw invalidCode()
        const role = boardRole(board, actor)
        if (role) return { board: present(board, role) }
        board.members = board.members.filter(m => m.userId !== actor)
        board.members.push({ userId: actor, role: 'editor', joinedAt: new Date(), sessionId: current.sessionId, expiresAt: current.expiresAt })
        await touch(board, session)
        return { board: present(board, 'editor') }
      })
      publishBoardEvent({ type: 'changed', boardId: found.boardId })
      return result
    })
  },
  // Caller holds the board lock (the canvas termination handler).
  async endJoinSessionLocked(id: string) {
    const removed = await transaction(async session => {
      await BoardJoinSession.deleteOne({ boardId: id }, { session })
      const board = await Board.findById(id).session(session)
      if (!board) return []
      const users = board.members.filter(m => m.sessionId).map(m => m.userId)
      if (users.length) { board.members = board.members.filter(m => !m.sessionId); await touch(board, session) }
      return users
    })
    for (const userId of removed) publishBoardEvent({ type: 'member', boardId: id, userId, role: null })
  },
  update(id: string, actor: string, input: z.infer<typeof boardPatch>) {
    return withBoardLock(id, async () => {
      const result = await boardOperations.update(id, actor, input)
      publishBoardEvent({ type: 'changed', boardId: id })
      return result
    })
  },
  remove(id: string, actor: string) {
    return withBoardLock(id, async () => {
      const result = await boardOperations.remove(id, actor)
      publishBoardEvent({ type: 'deleted', boardId: id })
      return result
    })
  },
  duplicate(id: string, actor: string) {
    return withBoardLock(id, async () => {
      const result = await boardOperations.duplicate(id, actor)
      publishBoardEvent({ type: 'changed', boardId: id })
      return result
    })
  },
  mutate(id: string, actor: string, input: { operationId: string; revision: number; operations: ElementOperation[] }, guard?: () => void) {
    id = objectId.parse(id)
    input = bulkMutation.parse(input)
    return withBoardLock(id, async () => {
      guard?.()
      const result = await boardOperations.mutate(id, actor, input)
      if (!result.duplicate) publishBoardEvent({
        type: 'mutation', boardId: id, actorId: actor, operationId: input.operationId,
        revision: result.revision, operations: input.operations,
      })
      return result
    })
  },
  invite(id: string, actor: string, input: z.infer<typeof invitationCreate>) {
    return withBoardLock(id, async () => {
      const result = await boardOperations.invite(id, actor, input)
      publishBoardEvent({ type: 'changed', boardId: id })
      return result
    })
  },
  revoke(id: string, actor: string, invitationId: string) {
    return withBoardLock(id, async () => {
      const result = await boardOperations.revoke(id, actor, invitationId)
      publishBoardEvent({ type: 'changed', boardId: id })
      return result
    })
  },
  async invitation(token: string, actor: string, accept: boolean) {
    if (!accept) return boardOperations.invitation(token, actor, false)
    const invite = await Invitation.findOne({ tokenHash: hash(token) }).select('boardId')
    if (!invite) throw new ApiError(404, 'INVALID_INVITATION', 'Invitation is invalid or expired.')
    return withBoardLock(invite.boardId, async () => {
      const result = await boardOperations.invitation(token, actor, true)
      publishBoardEvent({ type: 'changed', boardId: invite.boardId })
      return result
    })
  },
  member(id: string, actor: string, userId: string, role: 'editor' | 'viewer' | null) {
    return withBoardLock(id, async () => {
      const result = await boardOperations.member(id, actor, userId, role)
      publishBoardEvent({ type: 'member', boardId: id, userId, role })
      return result
    })
  },
}
