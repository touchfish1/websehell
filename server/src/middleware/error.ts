import { Request, Response, NextFunction } from 'express'

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  const message = typeof err === 'string' ? err : err?.message || 'Internal server error'
  console.error('[Error]', message)
  if (err?.stack) console.error('[Stack]', err.stack)
  res.status(500).json({ error: message })
}
