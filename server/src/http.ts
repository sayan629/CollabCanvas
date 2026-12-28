import type { Request, RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import { createHash } from 'node:crypto'
import type { Config } from './config.js'
import type { Account, Accounts } from './user.js'

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}
export type AuthRequest = Request & { identity?: Account }
const sessionListeners = new Set<(fingerprint: string) => void>()
export const sessionFingerprint = (token: string) => createHash('sha256').update(token).digest('hex')
export function onSessionEnded(listener: (fingerprint: string) => void) {
  sessionListeners.add(listener)
  return () => { sessionListeners.delete(listener) }
}
export function endSocketSession(token: unknown, config: Config) {
  if (typeof token !== 'string') return
  try { verifySession(token, config) } catch { return }
  const fingerprint = sessionFingerprint(token)
  for (const listener of sessionListeners) listener(fingerprint)
}
export function verifySession(token: unknown, config: Config): string {
  try {
    if (typeof token !== 'string') throw new Error()
    const claims = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'], issuer: 'collabcanvas', audience: 'collabcanvas-web' })
    if (typeof claims === 'string' || !claims.sub) throw new Error()
    return claims.sub
  } catch { throw new ApiError(401, 'UNAUTHENTICATED', 'A valid session is required.') }
}
export function requestSession(req: Request): unknown {
  const authorization = req.get('authorization')
  if (authorization !== undefined) return /^Bearer ([^\s]+)$/i.exec(authorization)?.[1]
  return req.cookies?.collabcanvas_session
}
export function authenticate(config: Config, repo: Accounts): RequestHandler {
  return async (req: AuthRequest, _res, next) => {
    let subject: string
    try {
      subject = verifySession(requestSession(req), config)
    } catch (error) { next(error); return }
    const user = await repo.byId(subject)
    if (!user) { next(new ApiError(401, 'UNAUTHENTICATED', 'A valid session is required.')); return }
    req.identity = user
    next()
  }
}
