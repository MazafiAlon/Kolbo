import { HttpError, badRequest, notFound } from '../lib/http-error.js';

export const apiNotFound = (_req, _res, next) => next(notFound());

// Express recognises error handlers by their four parameters, so `_next` must stay.
export function apiErrors(err, req, res, _next) {
  if (err.type === 'entity.parse.failed') err = badRequest('validation', 'invalid JSON');
  if (err.type === 'entity.too.large') err = new HttpError(413, 'validation', 'request too large');
  if (!(err instanceof HttpError)) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    return res.status(500).json({ error: { code: 'server-error', message: 'server error' } });
  }
  res.status(err.status).json({ error: { code: err.code, message: err.message } });
}
