import { Router, type Request, type RequestHandler } from 'express'
import multer from 'multer'
import { dirname } from 'node:path'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { ApiError, type AuthRequest } from './http.js'
import { objectId } from './boardValidation.js'
import { imageId } from './imageReferences.js'
import { imageBoardAccess, imageName, imageService, MAX_IMAGE_BYTES } from './imageService.js'
import type { ImageStorage } from './imageStorage.js'

export function imageRoutes(authenticate: RequestHandler, storage: ImageStorage) {
  const router = Router()
  const service = imageService(storage)
  const stages = new WeakMap<Request, string>()
  let activeUploads = 0
  const upload = multer({
    preservePath: true,
    storage: multer.diskStorage({
      destination(req, _file, callback) {
        void storage.beginStage().then(stage => {
          stages.set(req, stage.id)
          callback(null, dirname(stage.path))
        }, error => callback(error as Error, ''))
      },
      filename(req, _file, callback) { callback(null, stages.get(req)!) },
    }),
    limits: { fileSize: MAX_IMAGE_BYTES + 1, files: 1, fields: 0, parts: 2, headerPairs: 50 },
    fileFilter(_req, file, callback) {
      try { imageName(file.originalname, file.mimetype); callback(null, true) }
      catch (error) { callback(error as Error) }
    },
  }).single('file')
  const query = z.strictObject({ boardId: objectId })
  const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many image uploads.' } } })
  router.use(authenticate)
  router.post('/', limit, async (req: AuthRequest, res) => {
    const { boardId } = query.parse(req.query)
    const uploadKey = z.string().uuid().optional().parse(req.get('idempotency-key'))
    await imageBoardAccess(boardId, req.identity!.id, true)
    const length = Number(req.get('content-length') ?? 0)
    if (length > MAX_IMAGE_BYTES + 65536) throw new ApiError(413, 'UPLOAD_TOO_LARGE', 'Image exceeds the 10 MB limit.')
    if (activeUploads >= 4) throw new ApiError(429, 'UPLOAD_BUSY', 'Too many concurrent uploads. Try again shortly.')
    activeUploads++
    let received = 0, exceeded = false
    const countBytes = (chunk: Buffer) => {
      received += chunk.length
      if (received > MAX_IMAGE_BYTES + 65536) { exceeded = true; req.destroy() }
    }
    req.on('data', countBytes)
    try {
      await new Promise<void>((resolve, reject) => upload(req, res, error => error ? reject(error) : resolve()))
      if (!req.file || !stages.has(req)) throw new ApiError(400, 'INVALID_IMAGE', 'An image file is required.')
      if (req.file.size > MAX_IMAGE_BYTES) throw new ApiError(413, 'UPLOAD_TOO_LARGE', 'Image exceeds the 10 MB limit.')
      const result = await service.upload(boardId, req.identity!.id, stages.get(req)!, req.file.originalname, req.file.mimetype, req.file.size, uploadKey)
      res.status(201).json({ image: result })
    } catch (error) {
      if (exceeded) throw new ApiError(413, 'UPLOAD_TOO_LARGE', 'Image exceeds the 10 MB limit.')
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') throw new ApiError(413, 'UPLOAD_TOO_LARGE', 'Image exceeds the 10 MB limit.')
        throw new ApiError(400, 'INVALID_UPLOAD', 'Upload exactly one image in the file field.')
      }
      throw error
    } finally {
      req.off('data', countBytes)
      const stage = stages.get(req)
      if (stage) await storage.finishStage(stage).catch(() => console.error('Image staging cleanup failed.'))
      activeUploads--
    }
  })
  router.get('/:imageId', async (req: AuthRequest, res) => {
    const { boardId } = query.parse(req.query)
    await service.read(imageId(req.params.imageId), boardId, req.identity!.id, res, meta => {
      res.set({ 'Content-Type': meta.mimeType, 'Content-Length': String(meta.size), 'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' })
    })
  })
  router.delete('/:imageId', async (req: AuthRequest, res) => {
    const { boardId } = query.parse(req.query)
    res.json(await service.remove(imageId(req.params.imageId), boardId, req.identity!.id))
  })
  return router
}
