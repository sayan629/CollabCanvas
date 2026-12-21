import { randomUUID, createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import sharp from 'sharp'
import { pipeline } from 'node:stream/promises'
import { type Writable } from 'node:stream'
import { extname } from 'node:path'
import { ImageAsset, ImageReference } from './imageModels.js'
import { Board, BoardElement } from './boardModels.js'
import { boardService } from './boardService.js'
import { withBoardLock } from './boardEvents.js'
import { imageId } from './imageReferences.js'
import { ApiError } from './http.js'
import type { ImageStorage } from './imageStorage.js'

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const formats = {
  'image/png': { format: 'png', extensions: ['.png'] },
  'image/jpeg': { format: 'jpeg', extensions: ['.jpg', '.jpeg'] },
  'image/webp': { format: 'webp', extensions: ['.webp'] },
} as const
export type ImageMime = keyof typeof formats
const invalid = () => new ApiError(400, 'INVALID_IMAGE', 'Choose a valid PNG, JPEG or WEBP image up to 10 MB.')
export function imageName(name: string, mime: string): { name: string; mimeType: ImageMime } {
  if (!Object.hasOwn(formats, mime) || !name || name.length > 120 || /[\\/]/.test(name)
    || [...name].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 || /[\u202a-\u202e\u2066-\u2069]/.test(c))
    || name === '.' || name === '..') throw invalid()
  const mimeType = mime as ImageMime
  if (!(formats[mimeType].extensions as readonly string[]).includes(extname(name).toLowerCase())) throw invalid()
  return { name: name.trim(), mimeType }
}
export async function inspectImage(path: string, name: string, mime: string, size: number) {
  const fields = imageName(name, mime)
  if (size < 1 || size > MAX_IMAGE_BYTES) throw invalid()
  const handle = await fs.open(path, 'r')
  const bytes = Buffer.alloc(size)
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size !== size) throw invalid()
    let offset = 0
    while (offset < size) {
      const { bytesRead } = await handle.read(bytes, offset, size - offset, offset)
      if (!bytesRead) throw invalid()
      offset += bytesRead
    }
  } finally { await handle.close() }
  const header = bytes.subarray(0, 12)
  const signature = header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'png'
    : header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff ? 'jpeg'
    : header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : null
  if (signature !== formats[fields.mimeType].format) throw invalid()
  // Decode a bounded buffer so libvips does not retain a Windows file handle.
  if (signature === 'png') {
    let offset = 8, ended = false
    while (offset + 12 <= bytes.length) {
      const length = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8)
      if (length > bytes.length - offset - 12 || type === 'acTL') throw invalid()
      offset += length + 12
      if (type === 'IEND') { ended = length === 0 && offset === bytes.length; break }
    }
    if (!ended) throw invalid()
  } else if (signature === 'jpeg' && (bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9)) throw invalid()
  else if (signature === 'webp' && bytes.readUInt32LE(4) + 8 !== bytes.length) throw invalid()
  try {
    const decoder = sharp(bytes, { failOn: 'warning', limitInputPixels: 40_000_000, sequentialRead: true })
    const metadata = await decoder.metadata()
    if (metadata.format !== signature || !metadata.width || !metadata.height || (metadata.pages ?? 1) > 1) throw invalid()
    await decoder.stats()
    return { ...fields, width: metadata.width, height: metadata.height, size, contentHash: createHash('sha256').update(bytes).digest('hex') }
  } catch { throw invalid() }
}
function view(asset: { _id: unknown; boardId: string; uploadedBy: string; name: string; mimeType: string; size: number; width: number; height: number; createdAt: Date }) {
  return { id: String(asset._id), boardId: asset.boardId, uploadedBy: asset.uploadedBy, name: asset.name,
    mimeType: asset.mimeType, size: asset.size, width: asset.width, height: asset.height, createdAt: asset.createdAt }
}
export async function imageBoardAccess(boardId: string, actor: string, write = false) {
  const board = await boardService.get(boardId, actor)
  if (write && board.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your role cannot manage images.')
  return board
}
export function imageService(storage: ImageStorage) {
  return {
    async upload(boardId: string, actor: string, stageId: string, name: string, mime: string, size: number, uploadKey?: string) {
      const info = await inspectImage(storage.stagePath(stageId), name, mime, size)
      return withBoardLock(boardId, async () => {
        await imageBoardAccess(boardId, actor, true)
        if (uploadKey) {
          const existing = await ImageAsset.findOne({ boardId, uploadedBy: actor, uploadKey }).select('+contentHash')
          if (existing) {
            if (existing.state !== 'ready' || existing.contentHash !== info.contentHash)
              throw new ApiError(409, 'UPLOAD_CONFLICT', 'This upload ID is already in use.')
            return view(existing)
          }
        }
        const storageId = randomUUID()
        const asset = await ImageAsset.create({ ...info, ...(uploadKey ? { uploadKey } : {}), boardId, uploadedBy: actor, storageId, state: 'staging' })
        try { await storage.promote(stageId, storageId) }
        catch (error) {
          await ImageAsset.deleteOne({ _id: asset._id, state: 'staging' }).catch(() => console.error('Staged image metadata cleanup failed.'))
          throw error
        }
        try {
          const ready = await ImageAsset.findOneAndUpdate({ _id: asset._id, state: 'staging' }, { $set: { state: 'ready' } }, { returnDocument: 'after' })
          if (!ready) throw new Error('Image metadata could not be finalized.')
          return view(ready)
        } catch (error) {
          // Claim the staging record before removing a file after an uncertain write.
          try {
            const current = await ImageAsset.findById(asset._id)
            if (current?.state === 'ready') return view(current)
            const claimed = await ImageAsset.findOneAndUpdate({ _id: asset._id, state: 'staging' }, { $set: { state: 'deleting' } }, { returnDocument: 'after' })
            if (claimed) {
              await storage.remove(storageId)
              await ImageAsset.deleteOne({ _id: asset._id, state: 'deleting', referenceCount: 0 })
            }
          } catch { console.error('Staged image recovery requires review.') }
          throw error
        }
      })
    },
    async read(id: string, boardId: string, actor: string, destination: Writable, setHeaders: (meta: { mimeType: string; size: number }) => void) {
      id = imageId(id)
      // Check board access before revealing whether an image belongs to it.
      await imageBoardAccess(boardId, actor)
      const initial = await ImageAsset.findById(id).select('+storageId')
      if (!initial) throw new ApiError(404, 'NOT_FOUND', 'Image not found.')
      return withBoardLock('storage:' + initial.storageId, async () => {
        await imageBoardAccess(boardId, actor)
        const asset = await ImageAsset.findOne({ _id: id, state: 'ready' }).select('+storageId')
        if (!asset || (asset.boardId !== boardId && !await ImageReference.exists({ boardId, imageId: id })))
          throw new ApiError(404, 'NOT_FOUND', 'Image not found.')
        let stream
        try { stream = await storage.open(asset.storageId) }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new ApiError(404, 'NOT_FOUND', 'Image file is unavailable.')
          throw error
        }
        setHeaders({ mimeType: asset.mimeType, size: asset.size })
        await pipeline(stream, destination)
      })
    },
    async remove(id: string, boardId: string, actor: string) {
      id = imageId(id)
      return withBoardLock(boardId, async () => {
        const board = await imageBoardAccess(boardId, actor, true)
        const asset = await ImageAsset.findOne({ _id: id, boardId }).select('+storageId')
        if (!asset) throw new ApiError(404, 'NOT_FOUND', 'Image not found.')
        if (board.role !== 'owner' && asset.uploadedBy !== actor) throw new ApiError(403, 'FORBIDDEN', 'Only the owner or uploader can delete this image.')
        return withBoardLock('storage:' + asset.storageId, async () => {
          if (await ImageReference.exists({ imageId: id }) || await BoardElement.exists({ 'data.assetId': id }))
            throw new ApiError(409, 'IMAGE_IN_USE', 'Remove all board references before deleting this image.')
          const marked = await ImageAsset.findOneAndUpdate(
            { _id: id, referenceCount: 0, state: { $in: ['ready', 'deleting'] } }, { $set: { state: 'deleting' } }, { returnDocument: 'after' },
          )
          if (!marked) throw new ApiError(409, 'IMAGE_IN_USE', 'Image is in use or unavailable.')
          await storage.remove(asset.storageId)
          await ImageAsset.deleteOne({ _id: id, state: 'deleting', referenceCount: 0 })
          return { success: true }
        })
      })
    },
    async cleanup(apply = false, now = Date.now()) {
      let candidates = 0
      const cutoff = new Date(now - 24 * 60 * 60 * 1000)
      for (const file of await storage.list()) {
        if (file.modifiedAt > cutoff.getTime()) continue
        await withBoardLock('storage:' + file.id, async () => {
          if (await ImageAsset.exists({ storageId: file.id })) return
          candidates++
          if (apply) await storage.remove(file.id)
        })
      }
      // Only consider records whose original board is gone and which have no references.
      const records = ImageAsset.find({ updatedAt: { $lte: cutoff }, state: { $in: ['ready', 'deleting'] }, referenceCount: 0 })
        .select('+storageId').cursor()
      for await (const asset of records) {
        if (await Board.exists({ _id: asset.boardId }) || await ImageReference.exists({ imageId: asset._id.toString() })
          || await BoardElement.exists({ 'data.assetId': asset._id.toString() })) continue
        await withBoardLock('storage:' + asset.storageId, async () => {
          const filter = { _id: asset._id, referenceCount: 0, updatedAt: { $lte: cutoff }, state: { $in: ['ready', 'deleting'] as ('ready' | 'deleting')[] } }
          if (!await ImageAsset.exists(filter)) return
          candidates++
          if (!apply) return
          const claimed = await ImageAsset.findOneAndUpdate(filter, { $set: { state: 'deleting' } }, { returnDocument: 'after' })
          if (!claimed) return
          await storage.remove(asset.storageId)
          await ImageAsset.deleteOne({ _id: asset._id, state: 'deleting', referenceCount: 0 })
        })
      }
      return { mode: apply ? 'apply' : 'dry-run', candidates }
    },
  }
}
