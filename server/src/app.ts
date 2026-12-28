import express, { type Request, type Response, type NextFunction } from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { type Config } from './config.js'
import { ApiError, authenticate as createAuthenticate, endSocketSession, requestSession, type AuthRequest } from './http.js'
import { boardRoutes } from './boardRoutes.js'
import { imageRoutes } from './imageRoutes.js'
import { LocalImageStorage, type ImageStorage } from './imageStorage.js'
import { accounts as mongoAccounts, safeUser, type Accounts, type Account } from './user.js'
import { googleVerifier, type GoogleVerifier } from './google.js'

const email = z.string().trim().email().max(254).transform(v => v.toLowerCase())
const password = z.string().min(8).max(72).refine(v => Buffer.byteLength(v, 'utf8') <= 72 && /[A-Za-z]/.test(v) && /[0-9]/.test(v), 'Use letters and numbers, up to 72 bytes')
const register = z.object({ name: z.string().trim().min(1).max(80), email, password })
const login = z.object({ email, password: z.string().min(1).max(72), remember: z.boolean().default(true) })
const credential = z.object({ credential: z.string().min(1).max(16000) })
export function createApp(config: Config, deps: { accounts?: Accounts; google?: GoogleVerifier; databaseHealthy?: () => boolean; rateLimitMax?: number; imageStorage?: ImageStorage } = {}) {
  const repo = deps.accounts ?? mongoAccounts
  const google = deps.google ?? (config.GOOGLE_CLIENT_ID ? googleVerifier(config.GOOGLE_CLIENT_ID) : undefined)
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({ origin: config.CLIENT_ORIGIN, credentials: true }))
  app.use('/api/auth', express.json({ limit: '24kb' }))
  app.use(express.json({ limit: '2mb' }))
  app.use(cookieParser())
  // Require the configured browser origin on every mutation, including login and logout.
  app.use((req, _res, next) => {
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('origin') !== config.CLIENT_ORIGIN)
      return next(new ApiError(403, 'ORIGIN_REJECTED', 'Request origin is not allowed.'))
    next()
  })
  const cookie = 'collabcanvas_session'
  const options = { httpOnly: true, secure: config.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' }
  function session(req: Request, res: Response, user: Account, remember = true) {
    const token = jwt.sign({}, config.JWT_SECRET, { subject: user.id, expiresIn: config.JWT_EXPIRES_SECONDS, algorithm: 'HS256', issuer: 'collabcanvas', audience: 'collabcanvas-web' })
    // Cross-site deployments can explicitly request a bearer session.
    if (req.get('x-session-transport') === 'bearer') return { sessionToken: token }
    res.cookie(cookie, token, { ...options, ...(remember ? { maxAge: config.JWT_EXPIRES_SECONDS * 1000 } : {}) })
    return {}
  }
  const authenticate = createAuthenticate(config, repo)
  const limited = rateLimit({ windowMs: 15 * 60 * 1000, limit: deps.rateLimitMax ?? 30, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts.' } } })
  app.get('/api/health', (_req, res) => {
    const healthy = deps.databaseHealthy?.() ?? false
    res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', database: healthy ? 'connected' : 'unavailable' })
  })
  const router = express.Router()
  router.use(limited)
  router.post('/register', async (req, res) => {
    const data = register.parse(req.body)
    if (await repo.byEmail(data.email)) throw new ApiError(409, 'ACCOUNT_EXISTS', 'An account with this email already exists.')
    const passwordHash = await bcrypt.hash(data.password, 12)
    const user = await repo.create({ name: data.name, email: data.email, passwordHash })
    const transport = session(req, res, user); res.status(201).json({ user: safeUser(user), ...transport })
  })
  router.post('/login', async (req, res) => {
    const data = login.parse(req.body)
    const user = await repo.byEmail(data.email)
    if (!user?.passwordHash || !await bcrypt.compare(data.password, user.passwordHash))
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
    const transport = session(req, res, user, data.remember); res.json({ user: safeUser(user), ...transport })
  })
  router.post('/logout', (req, res) => {
    endSocketSession(requestSession(req), config)
    res.clearCookie(cookie, options); res.json({ success: true })
  })
  router.get('/me', authenticate, (req: AuthRequest, res) => { res.json({ user: safeUser(req.identity!) }) })
  async function verified(value: string) {
    if (!google) throw new ApiError(503, 'GOOGLE_NOT_CONFIGURED', 'Google authentication is not configured.')
    try { return await google.verify(value) } catch { throw new ApiError(401, 'INVALID_GOOGLE_TOKEN', 'Google credential could not be verified.') }
  }
  router.post('/google', async (req, res) => {
    const data = credential.extend({ remember: z.boolean().default(true) }).parse(req.body)
    const identity = await verified(data.credential)
    let user = await repo.byGoogle(identity.sub)
    if (!user) {
      if (await repo.byEmail(identity.email)) throw new ApiError(409, 'LINK_REQUIRED', 'Sign in to the existing account to link Google.')
      user = await repo.create({ name: identity.name, email: identity.email, googleSub: identity.sub, imageUrl: identity.imageUrl })
    } else if (identity.imageUrl && identity.imageUrl !== user.imageUrl && repo.updateGoogleImage) {
      await repo.updateGoogleImage(user.id, identity.imageUrl)
      user.imageUrl = identity.imageUrl
    }
    const transport = session(req, res, user, data.remember); res.json({ user: safeUser(user), ...transport })
  })
  router.post('/google/link', authenticate, async (req: AuthRequest, res) => {
    // Require password reauthentication for an existing password account.
    const data = credential.extend({ password: z.string().min(1).max(72) }).parse(req.body)
    const user = await repo.byEmail(req.identity!.email)
    if (!user?.passwordHash || !await bcrypt.compare(data.password, user.passwordHash))
      throw new ApiError(401, 'REAUTH_REQUIRED', 'Password verification is required.')
    const identity = await verified(data.credential)
    if (await repo.byGoogle(identity.sub) || !await repo.linkGoogle(user.id, identity.sub))
      throw new ApiError(409, 'LINK_EXISTS', 'Google identity is already linked.')
    res.json({ success: true })
  })
  app.use('/api/auth', router)
  app.use('/api/v1/uploads/images', imageRoutes(authenticate, deps.imageStorage ?? new LocalImageStorage(config.UPLOAD_DIR)))
  app.use('/api/v1', boardRoutes(authenticate))
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Endpoint not found.')))
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) { next(err); return }
    if (err instanceof z.ZodError) { res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request fields.' } }); return }
    if (err instanceof SyntaxError) { res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }); return }
    if (typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.too.large') {
      res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request is too large.' } }); return
    }
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 11000) {
      res.status(409).json({ error: { code: 'DUPLICATE', message: 'Resource already exists.' } }); return
    }
    if (err instanceof ApiError) { res.status(err.status).json({ error: { code: err.code, message: err.message } }); return }
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' } })
  })
  return app
}
