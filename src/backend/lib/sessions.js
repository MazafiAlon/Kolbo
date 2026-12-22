import { randomBytes, createHash } from 'node:crypto';

export const COOKIE = 'kolbo_sid';
export const SESSION_DAYS = 30;

// Only a hash of the token is stored, so a leaked database cannot be used to log in.
export const hashToken = token => createHash('sha256').update(token).digest('hex');

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore malformed */ }
    }
  }
  return out;
}

export const sessionToken = req => parseCookies(req.headers.cookie)[COOKIE];

/** Creates a session row and sets the cookie on the response. */
export function startSession(db, res, uid, { secure }) {
  const token = randomBytes(32).toString('base64url');
  const maxAge = SESSION_DAYS * 864e5;
  db.createSession(hashToken(token), uid, Date.now() + maxAge);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure, maxAge, path: '/' });
}

export function endSession(db, req, res) {
  const token = sessionToken(req);
  if (token) db.deleteSession(hashToken(token));
  res.clearCookie(COOKIE, { path: '/' });
}
