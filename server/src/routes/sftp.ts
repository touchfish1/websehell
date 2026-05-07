import { Router, Request, Response, NextFunction } from 'express'
import { eq } from 'drizzle-orm'
import { decrypt } from '../lib/crypto.js'
import { SFTPManager } from '../ssh/sftp-manager.js'
import multer from 'multer'
import path from 'path'

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } })

export function createSFTPRouter(db: any, schema: any, sftpManager: SFTPManager) {
  const router = Router()

  // Helper: resolve credentials for a connection
  function resolveCredentials(connectionId: string) {
    const row: any = db.select().from(schema.connections).where(eq(schema.connections.id, connectionId)).get()
    if (!row) throw new Error('Connection not found')

    const password = row.passwordEncrypted ? decrypt(row.passwordEncrypted) : undefined
    let privateKey: string | undefined
    let passphrase: string | undefined

    if (row.keyId) {
      const keyRow: any = db.select().from(schema.sshKeys).where(eq(schema.sshKeys.id, row.keyId)).get()
      if (keyRow) {
        try {
          privateKey = decrypt(keyRow.privateKeyEncrypted)
        } catch { /* ignore */ }
      }
    }

    return {
      host: row.host,
      port: row.port,
      username: row.username,
      password,
      privateKey,
      passphrase: undefined,
    }
  }

  // Helper: get string query param
  function qs(val: unknown): string {
    if (typeof val === 'string') return val
    if (Array.isArray(val) && val.length > 0) return String(val[0])
    return ''
  }

  // Helper: get string route param (Express 5 types may have string|string[])
  function p(val: unknown): string {
    if (typeof val === 'string') return val
    if (Array.isArray(val) && val.length > 0) return val[0]
    return String(val ?? '')
  }

  // Connect
  router.post('/:id/connect', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const creds = resolveCredentials(p(req.params.id))
      await sftpManager.connect(p(req.params.id), creds)
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Disconnect
  router.post('/:id/disconnect', async (req: Request, res: Response, next: NextFunction) => {
    try {
      await sftpManager.disconnect(p(req.params.id))
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Status
  router.get('/:id/status', (req: Request, res: Response) => {
    const connected = sftpManager.isConnected(p(req.params.id))
    res.json({ connected })
  })

  // List directory
  router.get('/:id/list', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dirPath = qs(req.query.path) || '/'
      const result = await sftpManager.listDir(p(req.params.id), dirPath)
      res.json(result)
    } catch (err: any) {
      next(err)
    }
  })

  // Stat (file info)
  router.get('/:id/stat', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filePath = qs(req.query.path)
      if (!filePath) { res.status(400).json({ error: 'path query param required' }); return }
      const result = await sftpManager.stat(p(req.params.id), filePath)
      res.json(result)
    } catch (err: any) {
      next(err)
    }
  })

  // Read file content
  router.get('/:id/read', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filePath = qs(req.query.path)
      if (!filePath) { res.status(400).json({ error: 'path query param required' }); return }
      const result = await sftpManager.readFile(p(req.params.id), filePath)
      res.json({
        filename: path.posix.basename(filePath),
        content: result.content,
        isBinary: result.isBinary,
        size: result.content.length,
      })
    } catch (err: any) {
      next(err)
    }
  })

  // Write file
  router.post('/:id/write', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { path: filePath, content } = req.body
      if (!filePath || content === undefined) { res.status(400).json({ error: 'path and content required' }); return }
      await sftpManager.writeFile(p(req.params.id), filePath, content)
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Mkdir
  router.post('/:id/mkdir', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { path: dirPath } = req.body
      if (!dirPath) { res.status(400).json({ error: 'path required' }); return }
      await sftpManager.mkdir(p(req.params.id), dirPath)
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Rename
  router.post('/:id/rename', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { source, destination } = req.body
      if (!source || !destination) { res.status(400).json({ error: 'source and destination required' }); return }
      await sftpManager.rename(p(req.params.id), source, destination)
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Delete file
  router.delete('/:id/remove', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filePath = qs(req.query.path)
      if (!filePath) { res.status(400).json({ error: 'path query param required' }); return }
      await sftpManager.deleteFile(p(req.params.id), filePath)
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Delete directory
  router.delete('/:id/rmdir', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dirPath = qs(req.query.path)
      if (!dirPath) { res.status(400).json({ error: 'path query param required' }); return }
      await sftpManager.deleteDir(p(req.params.id), dirPath)
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Chmod
  router.post('/:id/chmod', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { path: filePath, mode } = req.body
      if (!filePath || mode === undefined) { res.status(400).json({ error: 'path and mode required' }); return }
      await sftpManager.chmod(p(req.params.id), filePath, mode)
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Create empty file
  router.post('/:id/create-file', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { path: filePath } = req.body
      if (!filePath) { res.status(400).json({ error: 'path required' }); return }
      await sftpManager.createFile(p(req.params.id), filePath)
      res.json({ success: true })
    } catch (err: any) {
      next(err)
    }
  })

  // Download file (stream)
  router.get('/:id/download', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filePath = qs(req.query.path)
      if (!filePath) { res.status(400).json({ error: 'path query param required' }); return }
      const filename = path.posix.basename(filePath)
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
      const stream = sftpManager.createReadStream(p(req.params.id), filePath)
      stream.pipe(res)
      stream.on('error', () => { res.status(500).end() })
    } catch (err: any) {
      next(err)
    }
  })

  // Upload file (multipart)
  router.post('/:id/upload', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const destPath = req.body.path as string
      if (!destPath || !req.file) { res.status(400).json({ error: 'path and file required' }); return }
      const fullPath = path.posix.join(destPath, req.file.originalname)
      await sftpManager.writeFile(p(req.params.id), fullPath, req.file.buffer.toString('utf8'))
      res.json({ success: true, path: fullPath })
    } catch (err: any) {
      next(err)
    }
  })

  // Search files
  router.get('/:id/search', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dirPath = qs(req.query.path) || '/'
      const pattern = qs(req.query.pattern)
      if (!pattern) { res.status(400).json({ error: 'pattern query param required' }); return }
      const results = await sftpManager.searchFiles(p(req.params.id), dirPath, pattern)
      res.json(results)
    } catch (err: any) {
      next(err)
    }
  })

  return router
}
