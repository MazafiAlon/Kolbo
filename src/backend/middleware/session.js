import { HttpError, forbidden } from '../lib/http-error.js';
import { hashToken, sessionToken } from '../lib/sessions.js';

/** Sets req.user = { uid, email, admin } when the session cookie is valid, otherwise null. */
export const loadUser = db => (req, _res, next) => {
  const token = sessionToken(req);
  const u = token && db.sessionUser(hashToken(token), Date.now());
  req.user = u ? { uid: u.uid, email: u.email, admin: db.isAdmin(u.uid) } : null;
  next();
};

export const requireUser = (req, _res, next) => next(req.user ? undefined : new HttpError(401, 'auth/required'));

export const requireAdmin = (req, _res, next) =>
  next(req.user?.admin ? undefined : req.user ? forbidden() : new HttpError(401, 'auth/required'));

/** What the browser needs about the signed-in user (GET /api/me, and after login / sign-up). */
export function sessionPayload(db, uid) {
  const u = db.user(uid);
  return {
    user: { uid: u.uid, email: u.email },
    profile: { name: u.name, budget: u.budget, phone: u.phone, email: u.email },
    admin: db.isAdmin(uid)
  };
}
