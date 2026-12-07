import { NextFunction, Request, Response } from 'express'
import { DomainError } from '../domain/errors'

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

export function asyncHandler(fn: (req: Request<Record<string, string>, unknown, unknown>, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next)
  }
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: 'not_found', message: 'Rota não encontrada' })
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  void _next // Express identifies error middleware by its four-argument arity.
  if (err instanceof DomainError) {
    const status = { forbidden: 403, not_found: 404, invalid_transition: 409, validation_error: 422, file_too_large: 413, unsupported_type: 415, unauthorized: 401, email_taken: 409, invalid_credentials: 401 }[err.code]
    return res.status(status).json({ error: err.code, message: err.message })
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.code, message: err.message })
  }
  const details = err as { name?: string; message?: string; type?: string }
  if (details.name === 'MulterError') {
    return res.status(422).json({ error: 'validation_error', message: details.message })
  }
  if (details.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'bad_request', message: 'JSON inválido' })
  }
  console.log('erro inesperado', err)
  res.status(500).json({ error: 'internal_error', message: 'Erro interno' })
}
