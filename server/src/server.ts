import mongoose from 'mongoose'
import { loadConfig } from './config.js'
import { createApp } from './app.js'
import { User } from './user.js'
import { Board, BoardElement, BoardJoinSession, BoardPreference, Invitation, MutationReceipt } from './boardModels.js'
import { createServer } from 'node:http'
import { attachCollaboration } from './collaboration.js'
import { ImageAsset, ImageReference } from './imageModels.js'
const config = loadConfig()
try {
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 15000 })
  await Promise.all([User.init(), Board.init(), BoardElement.init(), BoardJoinSession.init(), BoardPreference.init(), Invitation.init(), MutationReceipt.init(), ImageAsset.init(), ImageReference.init()])
  const server = createServer(createApp(config, { databaseHealthy: () => mongoose.connection.readyState === 1 }))
  const collaboration = attachCollaboration(server, config)
  server.listen(config.PORT, () => console.log('CollabCanvas API listening on port ' + config.PORT))
  const stop = () => { collaboration.dispose(); collaboration.io.close(() => { void mongoose.disconnect().then(() => process.exit(0)) }) }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
} catch (error) {
  const category = error instanceof Error ? error.name : 'UnknownError'
  console.error('Backend startup failed (' + category + '). Check MongoDB and environment configuration.')
  await mongoose.disconnect().catch(() => {})
  process.exitCode = 1
}
