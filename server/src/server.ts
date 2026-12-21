import mongoose from 'mongoose'
import { loadConfig } from './config.js'
import { createApp } from './app.js'
import { User } from './user.js'
const config = loadConfig()
try {
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
  await User.init()
  const server = createApp(config, { databaseHealthy: () => mongoose.connection.readyState === 1 }).listen(config.PORT, () => console.log('CollabCanvas API listening on port ' + config.PORT))
  const stop = () => { server.close(() => { void mongoose.disconnect().then(() => process.exit(0)) }) }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
} catch {
  console.error('Backend startup failed. Check MongoDB and environment configuration.')
  process.exitCode = 1
}
