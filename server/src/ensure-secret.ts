import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

export function ensureSecret() {
  if (process.env.SERVER_SECRET) return
  const envPath = path.join(process.cwd(), '..', '.env')
  const secret = crypto.randomBytes(32).toString('hex')
  const line = `SERVER_SECRET=${secret}`
  try {
    fs.appendFileSync(envPath, `\n${line}\n`)
    console.log('[Setup] SERVER_SECRET generated and saved to .env')
  } catch {
    console.warn('[Setup] Could not write .env, using ephemeral secret')
  }
  process.env.SERVER_SECRET = secret
}
