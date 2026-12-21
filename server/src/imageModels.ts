import { Schema, model } from 'mongoose'

export type ImageRecord = {
  boardId: string; uploadedBy: string; storageId: string; name: string
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; size: number; width: number; height: number
  state: 'staging' | 'ready' | 'deleting'; referenceCount: number
  uploadKey?: string; contentHash?: string
  createdAt: Date; updatedAt: Date
}
const imageSchema = new Schema<ImageRecord>({
  boardId: { type: String, required: true, immutable: true },
  uploadedBy: { type: String, required: true, immutable: true },
  storageId: { type: String, required: true, unique: true, immutable: true, select: false },
  name: { type: String, required: true, maxlength: 120 },
  mimeType: { type: String, enum: ['image/png', 'image/jpeg', 'image/webp'], required: true },
  size: { type: Number, required: true, min: 1, max: 10485760 },
  width: { type: Number, required: true, min: 1 }, height: { type: Number, required: true, min: 1 },
  state: { type: String, enum: ['staging', 'ready', 'deleting'], required: true },
  referenceCount: { type: Number, required: true, min: 0, default: 0 },
  uploadKey: { type: String, select: false }, contentHash: { type: String, select: false },
}, { timestamps: true })
imageSchema.index({ boardId: 1, createdAt: -1 })
imageSchema.index({ boardId: 1, uploadedBy: 1, uploadKey: 1 }, { unique: true, partialFilterExpression: { uploadKey: { $type: 'string' } } })
export const ImageAsset = model<ImageRecord>('ImageAsset', imageSchema)

const referenceSchema = new Schema<{ boardId: string; elementId: string; imageId: string }>({
  boardId: { type: String, required: true }, elementId: { type: String, required: true }, imageId: { type: String, required: true },
}, { timestamps: true })
referenceSchema.index({ boardId: 1, elementId: 1 }, { unique: true })
referenceSchema.index({ imageId: 1 })
export const ImageReference = model('ImageReference', referenceSchema)
