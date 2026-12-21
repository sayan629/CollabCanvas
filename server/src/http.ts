import type { Request, RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import type { Config } from './config.js'
import type { Account, Accounts } from './user.js'

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}
export type AuthRequest = Request & { identity?: Account }
export function authenticate(config: Config, repo: Accounts): RequestHandler {
  return async (req: AuthRequest, _res, next) => {
    let subject: string
    try {
      const token: unknown = req.cookies.collabcanvas_session
      if (typeof token !== 'string') throw new Error()
      const claims = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'], issuer: 'collabcanvas', audience: 'collabcanvas-web' })
      if (typeof claims === 'string' || !claims.sub) throw new Error()
      subject = claims.sub
    } catch { next(new ApiError(401, 'UNAUTHENTICATED', 'A valid session is required.')); return }
    const user = await repo.byId(subject)
    if (!user) { next(new ApiError(401, 'UNAUTHENTICATED', 'A valid session is required.')); return }
    req.identity = user
    next()
  }
}
