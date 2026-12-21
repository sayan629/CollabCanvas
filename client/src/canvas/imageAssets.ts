import { indexedBoardStorage } from './indexedStorage'

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export type ImagePreview = { blob: Blob; name: string; width: number; height: number; url: string }

export async function previewImage(file: File): Promise<ImagePreview> {
  if (!IMAGE_TYPES.includes(file.type as (typeof IMAGE_TYPES)[number])) throw new Error('Choose a PNG, JPEG or WEBP image.')
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Images must be 10 MB or smaller.')
  if (!file.size) throw new Error('The image file is empty.')
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(file) } catch { throw new Error('This image could not be decoded.') }
  const { width, height } = bitmap
  bitmap.close()
  if (!width || !height) throw new Error('This image has invalid dimensions.')
  return { blob: file, name: file.name, width, height, url: URL.createObjectURL(file) }
}

export class ImageAssetCache {
  private images = new Map<string, ImageBitmap | null>()
  private pending = new Map<string, Promise<void>>()
  private disposed = false
  constructor(private userId: string, private boardId: string, private changed: () => void,
    private load?: (assetId: string) => Promise<Blob>) {}
  activate() { this.disposed = false }
  get(assetId: string) { return this.images.get(assetId) }
  async ensure(assetId: string) {
    if (this.images.has(assetId)) return
    const existing = this.pending.get(assetId)
    if (existing) return existing
    const task = (async () => {
      try {
        const blob = this.load ? await this.load(assetId) : await indexedBoardStorage.getImage(this.userId, this.boardId, assetId)
        if (!blob) { this.images.set(assetId, null); return }
        const bitmap = await createImageBitmap(blob)
        if (this.disposed) bitmap.close()
        else this.images.set(assetId, bitmap)
      } catch { if (!this.disposed) this.images.set(assetId, null) }
      finally { this.pending.delete(assetId); if (!this.disposed) this.changed() }
    })()
    this.pending.set(assetId, task)
    return task
  }
  dispose() { this.disposed = true; for (const image of this.images.values()) image?.close(); this.images.clear() }
}
