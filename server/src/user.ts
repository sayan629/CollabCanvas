import mongoose, { Schema } from 'mongoose'
export type UserRecord = { name: string; email: string; passwordHash?: string; googleSub?: string; imageUrl?: string }
const schema = new Schema<UserRecord>({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, select: false },
  googleSub: { type: String, select: false },
  imageUrl: String,
}, { timestamps: true })
schema.index({ googleSub: 1 }, { unique: true, partialFilterExpression: { googleSub: { $type: 'string' } } })
export const User = mongoose.model<UserRecord>('User', schema)
export type Account = UserRecord & { id: string }
export interface Accounts {
  byEmail(email: string): Promise<Account | null>
  byGoogle(sub: string): Promise<Account | null>
  byId(id: string): Promise<Account | null>
  create(data: UserRecord): Promise<Account>
  linkGoogle(id: string, sub: string): Promise<boolean>
  updateGoogleImage?(id: string, imageUrl: string): Promise<void>
}
function account(doc: mongoose.HydratedDocument<UserRecord> | null): Account | null {
  return doc ? { id: doc._id.toString(), name: doc.name, email: doc.email, passwordHash: doc.passwordHash, googleSub: doc.googleSub, imageUrl: doc.imageUrl } : null
}
export const accounts: Accounts = {
  async byEmail(email) { return account(await User.findOne({ email }).select('+passwordHash +googleSub')) },
  async byGoogle(googleSub) { return account(await User.findOne({ googleSub }).select('+googleSub')) },
  async byId(id) { if (!mongoose.isValidObjectId(id)) return null; return account(await User.findById(id)) },
  async create(data) { return account(await User.create(data))! },
  async linkGoogle(id, googleSub) {
    const result = await User.updateOne({ _id: id, googleSub: { $exists: false } }, { $set: { googleSub } })
    return result.modifiedCount === 1
  },
  async updateGoogleImage(id, imageUrl) {
    await User.updateOne({ _id: id }, { $set: { imageUrl } })
  },
}
export function safeUser(user: Account) {
  return { id: user.id, name: user.name, email: user.email, imageUrl: user.imageUrl ?? null }
}
