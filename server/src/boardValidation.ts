import { z } from 'zod'

export const objectId = z.string().regex(/^[a-f\d]{24}$/i).transform(id => id.toLowerCase())
export const keyId = z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/)
export const memberRole = z.enum(['editor', 'viewer'])
export const boardFields = {
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500),
  background: z.enum(['mint', 'paper', 'carbon']),
}
export const boardCreate = z.strictObject({
  title: boardFields.title, description: boardFields.description.default(''), background: boardFields.background.default('mint'),
})
export const boardPatch = z.strictObject(boardFields).partial().refine(v => Object.keys(v).length > 0)
const number = z.number().finite()
const coordinate = number.min(-1000000).max(1000000)
const color = z.string().regex(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i)
const shape = z.enum(['rectangle', 'circle', 'ellipse', 'triangle', 'line', 'arrow', 'diamond', 'polygon'])
const fields = {
  type: z.enum(['stroke', 'shape', 'text', 'sticky', 'image']),
  x: coordinate, y: coordinate, w: number.min(0).max(1000000), h: number.min(0).max(1000000),
  points: z.array(z.strictObject({ x: coordinate, y: coordinate })).min(1).max(20000).optional(),
  shape: shape.optional(), text: z.string().max(20000).optional(),
  stroke: color, fill: color, width: number.min(0).max(1000), fontSize: number.min(1).max(1000),
  opacity: number.min(0).max(1), rotation: number.min(-100000).max(100000),
  assetId: keyId.optional(), alt: z.string().max(500).optional(),
  intrinsicWidth: number.int().positive().max(100000).optional(), intrinsicHeight: number.int().positive().max(100000).optional(),
}
export const elementChanges = z.strictObject(fields).omit({ type: true }).partial().refine(v => Object.keys(v).length > 0)
export const elementData = z.strictObject(fields).superRefine((v, ctx) => {
  const invalid = (message: string) => ctx.addIssue({ code: 'custom', message })
  if (v.type === 'stroke' && !v.points?.length) invalid('Stroke points are required.')
  if (v.type === 'shape' && !v.shape) invalid('Shape is required.')
  if ((v.type === 'text' || v.type === 'sticky') && v.text === undefined) invalid('Text is required.')
  if (v.type === 'image' && (!v.assetId || !v.alt || !v.intrinsicWidth || !v.intrinsicHeight)) invalid('Image metadata is required.')
  if (v.type !== 'stroke' && v.points) invalid('Only strokes may contain points.')
  if (v.type !== 'shape' && v.shape) invalid('Only shapes may specify a shape.')
  if (v.type !== 'image' && (v.assetId || v.alt || v.intrinsicWidth || v.intrinsicHeight)) invalid('Only images may contain image metadata.')
})
export type ElementData = z.infer<typeof elementData>
export const elementCreate = z.strictObject({ id: keyId, data: elementData })
export const mutationHeader = { operationId: keyId, revision: z.number().int().nonnegative() }
export const elementOperation = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), element: elementCreate }),
  z.strictObject({ type: z.literal('update'), elementId: keyId, changes: elementChanges }),
  z.strictObject({ type: z.literal('delete'), elementId: keyId }),
])
export const bulkMutation = z.strictObject({ ...mutationHeader, operations: z.array(elementOperation).min(1).max(100) })
export type ElementOperation = z.infer<typeof elementOperation>
export const invitationCreate = z.strictObject({ role: memberRole, expiresInHours: z.number().int().min(1).max(720).default(168) })
export const listQuery = z.strictObject({
  q: z.string().trim().max(100).default(''),
  scope: z.enum(['all', 'owned', 'shared']).default('all'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})
