import 'dotenv/config'
import { z } from 'zod'
const schema = z.object({
  NODE_ENV: z.enum(['development','test','production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_ORIGIN: z.string().url().refine(v => new URL(v).origin === v, 'Use an origin without a trailing slash'),
  MONGODB_URI: z.string().startsWith('mongodb'),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_SECONDS: z.coerce.number().int().positive().max(604800).default(86400),
  GOOGLE_CLIENT_ID: z.string().optional(),
  UPLOAD_DIR: z.string().min(1).optional(),
})
export type Config = z.infer<typeof schema>
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return schema.parse(env)
}
