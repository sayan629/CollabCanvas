import { Schema, model } from 'mongoose'
import { elementData, type ElementData } from './boardValidation.js'

export type Role = 'owner' | 'editor' | 'viewer'
type Member = { userId: string; role: 'editor' | 'viewer'; joinedAt: Date; sessionId?: string; expiresAt?: Date }
export type BoardRecord = {
  title: string; description: string; ownerId: string; visibility: 'private'
  background: 'mint' | 'paper' | 'carbon'; members: Member[]; revision: number
  createdAt: Date; updatedAt: Date
}
const memberSchema = new Schema<Member>({
  userId: { type: String, required: true }, role: { type: String, enum: ['editor', 'viewer'], required: true },
  joinedAt: { type: Date, required: true },
  sessionId: { type: String }, expiresAt: { type: Date },
}, { _id: false })
const boardSchema = new Schema<BoardRecord>({
  title: { type: String, required: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 500 },
  ownerId: { type: String, required: true, immutable: true },
  visibility: { type: String, enum: ['private'], default: 'private', required: true },
  background: { type: String, enum: ['mint', 'paper', 'carbon'], default: 'mint', required: true },
  members: { type: [memberSchema], default: [], validate: (members: Member[]) => new Set(members.map(m => m.userId)).size === members.length },
  revision: { type: Number, min: 0, default: 0, required: true },
}, { timestamps: true })
boardSchema.index({ ownerId: 1, updatedAt: -1 })
boardSchema.index({ 'members.userId': 1, updatedAt: -1 })
export const Board = model<BoardRecord>('Board', boardSchema)

type ElementRecord = { boardId: string; elementId: string; data: ElementData; createdBy: string; updatedBy: string }
const elementSchema = new Schema<ElementRecord>({
  boardId: { type: String, required: true, immutable: true },
  elementId: { type: String, required: true, immutable: true },
  data: { type: Schema.Types.Mixed, required: true, validate: (value: unknown) => elementData.safeParse(value).success },
  createdBy: { type: String, required: true, immutable: true }, updatedBy: { type: String, required: true },
}, { timestamps: true })
elementSchema.index({ boardId: 1, elementId: 1 }, { unique: true })
elementSchema.index({ 'data.assetId': 1 }, { sparse: true })
export const BoardElement = model<ElementRecord>('BoardElement', elementSchema)

type InvitationRecord = { boardId: string; tokenHash: string; role: 'editor' | 'viewer'; createdBy: string; expiresAt: Date; revokedAt: Date | null }
const invitationSchema = new Schema<InvitationRecord>({
  boardId: { type: String, required: true, index: true, immutable: true },
  tokenHash: { type: String, required: true, unique: true, immutable: true, select: false },
  role: { type: String, enum: ['editor', 'viewer'], required: true },
  createdBy: { type: String, required: true }, expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } })
export const Invitation = model<InvitationRecord>('BoardInvitation', invitationSchema)

const joinSessionSchema = new Schema<{ boardId: string; code: string; sessionId: string; expiresAt: Date }>({
  boardId: { type: String, required: true, unique: true },
  code: { type: String, required: true, unique: true, select: false },
  sessionId: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
})
export const BoardJoinSession = model('BoardJoinSession', joinSessionSchema)

type ReceiptRecord = { boardId: string; operationId: string; actorId: string; fingerprint: string; revision: number }
const receiptSchema = new Schema<ReceiptRecord>({
  boardId: { type: String, required: true }, operationId: { type: String, required: true },
  actorId: { type: String, required: true }, fingerprint: { type: String, required: true }, revision: { type: Number, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } })
receiptSchema.index({ boardId: 1, operationId: 1 }, { unique: true })
export const MutationReceipt = model<ReceiptRecord>('BoardMutationReceipt', receiptSchema)

const preferenceSchema = new Schema<{ userId: string; boardId: string; favorite: boolean; openedAt: Date | null }>({
  userId: { type: String, required: true }, boardId: { type: String, required: true },
  favorite: { type: Boolean, default: false }, openedAt: { type: Date, default: null },
}, { timestamps: true })
preferenceSchema.index({ userId: 1, boardId: 1 }, { unique: true })
export const BoardPreference = model('BoardPreference', preferenceSchema)
