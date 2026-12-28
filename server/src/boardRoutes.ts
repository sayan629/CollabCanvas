import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { rateLimit } from 'express-rate-limit'
import { type AuthRequest } from './http.js'
import { boardService } from './boardService.js'
import { BoardPreference } from './boardModels.js'
import { User } from './user.js'
import { boardCreate, boardPatch, objectId, keyId, listQuery, invitationCreate, memberRole,
  mutationHeader, elementCreate, elementChanges, bulkMutation } from './boardValidation.js'

const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const boardId = (req: AuthRequest) => objectId.parse(req.params.boardId)
const actor = (req: AuthRequest) => req.identity!.id
export function boardRoutes(authenticate: RequestHandler) {
  const router = Router()
  router.use(authenticate)
  const codeAttempts = rateLimit({ windowMs: 10 * 60 * 1000, limit: 5,
    keyGenerator: req => actor(req), standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many code attempts. Try again in 10 minutes.' } } })
  const globalCodeAttempts = rateLimit({ windowMs: 10 * 60 * 1000, limit: 20,
    keyGenerator: () => 'all-code-attempts', standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Code joining is busy. Try again shortly.' } } })
  router.post('/join/code', globalCodeAttempts, codeAttempts, async (req, res) => {
    const { code } = z.strictObject({ code: z.string().regex(/^\d{4}$/) }).parse(req.body)
    res.json(await boardService.joinByCode(code, actor(req)))
  })
  router.post('/boards/:boardId/join-code', async (req, res) => {
    const { rotate } = z.strictObject({ rotate: z.boolean().default(false) }).parse(req.body ?? {})
    res.json(await boardService.joinCode(boardId(req), actor(req), rotate))
  })
  async function decorate<T extends { id: string; ownerId: string; members: { userId: string }[] }>(boards: T[], userId: string) {
    const ids = [...new Set(boards.flatMap(b => [b.ownerId, ...b.members.map(m => m.userId)]))]
    const [users, preferences] = await Promise.all([
      User.find({ _id: { $in: ids } }).select('name').lean(),
      BoardPreference.find({ userId, boardId: { $in: boards.map(b => b.id) } }).lean(),
    ])
    const names = new Map(users.map(u => [String(u._id), u.name]))
    const prefs = new Map(preferences.map(p => [p.boardId, p]))
    return boards.map(b => ({ ...b, ownerName: names.get(b.ownerId) ?? 'Unknown owner',
      members: b.members.map(m => ({ ...m, name: names.get(m.userId) ?? 'Member' })),
      favorite: prefs.get(b.id)?.favorite ?? false, openedAt: prefs.get(b.id)?.openedAt ?? null }))
  }
  router.get('/boards', async (req, res) => {
    const result = await boardService.list(actor(req), listQuery.parse(req.query))
    res.json({ ...result, boards: await decorate(result.boards, actor(req)) })
  })
  router.post('/boards', async (req, res) => {
    res.status(201).json({ board: await boardService.create(actor(req), boardCreate.parse(req.body)) })
  })
  router.get('/boards/:boardId', async (req, res) => {
    const [board] = await decorate([await boardService.get(boardId(req), actor(req))], actor(req))
    res.json({ board })
  })
  router.patch('/boards/:boardId/preference', async (req, res) => {
    const id = boardId(req)
    await boardService.get(id, actor(req))
    const input = z.strictObject({ favorite: z.boolean().optional(), opened: z.literal(true).optional() })
      .refine(v => Object.keys(v).length > 0).parse(req.body)
    await BoardPreference.findOneAndUpdate({ userId: actor(req), boardId: id }, {
      ...(input.favorite === undefined ? {} : { favorite: input.favorite }),
      ...(input.opened ? { openedAt: new Date() } : {}),
    }, { upsert: true, setDefaultsOnInsert: true })
    res.json({ success: true })
  })
  router.patch('/boards/:boardId', async (req, res) => {
    res.json({ board: await boardService.update(boardId(req), actor(req), boardPatch.parse(req.body)) })
  })
  router.delete('/boards/:boardId', async (req, res) => {
    res.json(await boardService.remove(boardId(req), actor(req)))
  })
  router.post('/boards/:boardId/duplicate', async (req, res) => {
    z.strictObject({}).parse(req.body ?? {})
    res.status(201).json({ board: await boardService.duplicate(boardId(req), actor(req)) })
  })
  router.get('/boards/:boardId/elements', async (req, res) => {
    res.json(await boardService.snapshot(boardId(req), actor(req)))
  })
  router.post('/boards/:boardId/elements', async (req, res) => {
    const data = z.strictObject({ ...mutationHeader, element: elementCreate }).parse(req.body)
    res.status(201).json(await boardService.mutate(boardId(req), actor(req), {
      operationId: data.operationId, revision: data.revision, operations: [{ type: 'create', element: data.element }],
    }))
  })
  router.post('/boards/:boardId/elements/bulk', async (req, res) => {
    res.json(await boardService.mutate(boardId(req), actor(req), bulkMutation.parse(req.body)))
  })
  router.patch('/boards/:boardId/elements/:elementId', async (req, res) => {
    const data = z.strictObject({ ...mutationHeader, changes: elementChanges }).parse(req.body)
    res.json(await boardService.mutate(boardId(req), actor(req), {
      operationId: data.operationId, revision: data.revision,
      operations: [{ type: 'update', elementId: keyId.parse(req.params.elementId), changes: data.changes }],
    }))
  })
  router.delete('/boards/:boardId/elements/:elementId', async (req, res) => {
    const data = z.strictObject(mutationHeader).parse(req.body)
    res.json(await boardService.mutate(boardId(req), actor(req), {
      ...data, operations: [{ type: 'delete', elementId: keyId.parse(req.params.elementId) }],
    }))
  })
  router.post('/boards/:boardId/invitations', async (req, res) => {
    res.status(201).json({ invitation: await boardService.invite(boardId(req), actor(req), invitationCreate.parse(req.body)) })
  })
  router.delete('/boards/:boardId/invitations/:invitationId', async (req, res) => {
    res.json(await boardService.revoke(boardId(req), actor(req), objectId.parse(req.params.invitationId)))
  })
  router.get('/invitations/:token', async (req, res) => {
    res.json({ invitation: await boardService.invitation(token.parse(req.params.token), actor(req), false) })
  })
  router.post('/invitations/:token/accept', async (req, res) => {
    z.strictObject({}).parse(req.body ?? {})
    res.json(await boardService.invitation(token.parse(req.params.token), actor(req), true))
  })
  router.patch('/boards/:boardId/members/:userId', async (req, res) => {
    const { role } = z.strictObject({ role: memberRole }).parse(req.body)
    res.json({ board: await boardService.member(boardId(req), actor(req), objectId.parse(req.params.userId), role) })
  })
  router.delete('/boards/:boardId/members/:userId', async (req, res) => {
    res.json({ board: await boardService.member(boardId(req), actor(req), objectId.parse(req.params.userId), null) })
  })
  return router
}
