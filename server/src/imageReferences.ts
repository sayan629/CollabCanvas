import type { ClientSession } from 'mongoose'
import { ImageAsset, ImageReference } from './imageModels.js'
import { ApiError } from './http.js'
import type { ElementData } from './boardValidation.js'

const invalid = () => new ApiError(400, 'INVALID_IMAGE', 'Image is unavailable for this board.')
export function imageId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw invalid()
  return value.toLowerCase()
}
export async function linkImage(boardId: string, elementId: string, data: ElementData, session: ClientSession, sourceBoard = boardId) {
  if (data.type !== 'image') return
  const id = imageId(data.assetId)
  const asset = await ImageAsset.findOne({ _id: id, state: 'ready' }).session(session)
  if (!asset || asset.width !== data.intrinsicWidth || asset.height !== data.intrinsicHeight) throw invalid()
  if (asset.boardId !== sourceBoard && !await ImageReference.exists({ boardId: sourceBoard, imageId: id }).session(session)) throw invalid()
  const linked = await ImageAsset.updateOne({ _id: id, state: 'ready' }, { $inc: { referenceCount: 1 } }, { session })
  if (!linked.modifiedCount) throw invalid()
  await ImageReference.create([{ boardId, elementId, imageId: id }], { session })
}
export async function unlinkImage(boardId: string, elementId: string, session: ClientSession) {
  const reference = await ImageReference.findOneAndDelete({ boardId, elementId }, { session })
  if (!reference) return
  const result = await ImageAsset.updateOne({ _id: reference.imageId, referenceCount: { $gt: 0 } }, { $inc: { referenceCount: -1 } }, { session })
  if (!result.modifiedCount) throw new Error('Image reference count is inconsistent.')
}
export async function unlinkBoardImages(boardId: string, session: ClientSession) {
  const refs = await ImageReference.find({ boardId }).session(session)
  for (const ref of refs) await unlinkImage(boardId, ref.elementId, session)
}
