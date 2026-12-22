import { forbidden } from '../lib/http-error.js';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // the UI sets per-product colours in style attributes
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: blob:", // product photos are data: URLs, blob: while resizing an upload
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

export function securityHeaders({ hsts }) {
  return (_req, res, next) => {
    res.set({ 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
    if (hsts) res.set('Strict-Transport-Security', 'max-age=15552000');
    next();
  };
}

/** Rejects cross-site writes. Browsers always send Origin on POST/PUT/PATCH/DELETE. */
export function sameOriginWrites(req, _res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.headers.origin;
  if (!origin) return next(); // non-browser clients (curl, tests)
  let host = null;
  try { host = new URL(origin).host; } catch { /* "null" or garbage */ }
  next(host === req.headers.host ? undefined : forbidden());
}

export const noStore = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };
