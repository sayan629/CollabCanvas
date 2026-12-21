import mongoose from 'mongoose'
import { loadConfig } from './config.js'
import { LocalImageStorage } from './imageStorage.js'
import { imageService } from './imageService.js'

try {
  const config = loadConfig()
  const args = process.argv.slice(2)
  if (args.some(arg => arg !== '--apply')) throw new Error('Invalid arguments.')
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 8000 })
  const result = await imageService(new LocalImageStorage(config.UPLOAD_DIR)).cleanup(args.includes('--apply'))
  console.log('Image orphan cleanup: ' + result.mode + ', candidates: ' + result.candidates)
} catch {
  console.error('Image orphan cleanup failed. Review database and storage availability.')
  process.exitCode = 1
} finally { await mongoose.disconnect() }
