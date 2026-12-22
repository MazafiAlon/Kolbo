// The signed-in user's own session, profile and password.
import { Router } from 'express';
import { HttpError, badRequest, forbidden } from '../lib/http-error.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import { startSession } from '../lib/sessions.js';
import { str, password as pw } from '../lib/validate.js';
import { requireUser, sessionPayload } from '../middleware/session.js';

export default function meRoutes({ db, config, limiters }) {
  const r = Router();

  r.get('/', (req, res) => res.json(req.user ? sessionPayload(db, req.user.uid) : { user: null }));

  r.put('/profile', requireUser, (req, res) => {
    const name = str(req.body.name, 80, 'name', { required: true });
    const budget = str(req.body.budget, 30, 'budget');
    const phone = str(req.body.phone, 30, 'phone');
    // Customers must keep a valid budget number. Admins may have none.
    if ((budget || !req.user.admin) && !db.budgetValid(budget)) throw badRequest('budget/not-found');
    db.updateProfile(req.user.uid, { name, budget, phone });
    res.json(sessionPayload(db, req.user.uid));
  });

  r.put('/password', requireUser, async (req, res) => {
    const current = pw(req.body.current), next = pw(req.body.password);
    if (next.length < 6 || next.length > 200) throw badRequest('auth/weak-password');
    if (limiters.login.tooMany(`password|${req.user.uid}`)) throw new HttpError(429, 'auth/too-many-requests');
    if (!(await verifyPassword(current, db.userByEmail(req.user.email).pass_hash))) throw forbidden('auth/wrong-current');
    db.setPassword(req.user.uid, await hashPassword(next));
    db.deleteUserSessions(req.user.uid); // signs out every other device
    startSession(db, res, req.user.uid, { secure: config.secureCookies });
    res.json({ ok: true });
  });

  return r;
}
