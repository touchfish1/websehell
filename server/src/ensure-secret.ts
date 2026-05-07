import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data')
const SECRET_FILE = path.join(DATA_DIR, '.server_secret')

export function ensureSecret() {
  // 1. Environment variable takes precedence
  if (process.env.SERVER_SECRET) return

  // 2. Check for persistent secret file in data directory
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const stored = fs.readFileSync(SECRET_FILE, 'utf-8').trim()
      if (stored) {
        process.env.SERVER_SECRET = stored
        return
      }
    }
  } catch { /* ignore */ }

  // 3. Generate new secret and persist to data directory
  const secret = crypto.randomBytes(32).toString('hex')
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    fs.writeFileSync(SECRET_FILE, secret, 'utf-8')
    console.log('[Setup] SERVER_SECRET generated and saved to', SECRET_FILE)
  } catch {
    console.warn('[Setup] Could not persist SERVER_SECRET, using ephemeral secret')
  }

  process.env.SERVER_SECRET = secret
}
