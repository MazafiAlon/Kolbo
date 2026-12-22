// Sign-up, login and logout. Everything else about the signed-in user is in me.js.
import { Router } from 'express';
import { HttpError, badRequest } from '../lib/http-error.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import { startSession, endSession } from '../lib/sessions.js';
import { str, password as pw, EMAIL_RE } from '../lib/validate.js';
import { sessionPayload } from '../middleware/session.js';

// A real hash of a random string: a login for an unknown email takes as long as a wrong password.
const DUMMY_HASH = await hashPassword(Math.random().toString(36));

export default function authRoutes({ db, config, limiters }) {
  const r = Router();
  const secure = config.secureCookies;

  r.post('/signup', async (req, res) => {
    const email = str(req.body.email, 120, 'email', { required: true });
    const password = pw(req.body.password);
    const name = str(req.body.name, 80, 'name', { required: true });
    const budget = str(req.body.budget, 30, 'budget', { required: true });
    const phone = str(req.body.phone, 30, 'phone');
    if (limiters.signup.tooMany(req.ip)) throw new HttpError(429, 'auth/too-many-requests');
    if (!EMAIL_RE.test(email)) throw badRequest('auth/invalid-email');
    if (password.length < 6 || password.length > 200) throw badRequest('auth/weak-password');
    if (!db.budgetValid(budget)) throw badRequest('budget/not-found');
    if (db.userByEmail(email)) throw new HttpError(409, 'auth/email-already-in-use');
    const uid = db.createUser({ email, passHash: await hashPassword(password), name, budget, phone });
    startSession(db, res, uid, { secure });
    res.status(201).json(sessionPayload(db, uid));
  });

  r.post('/login', async (req, res) => {
    const email = str(req.body.email, 120, 'email', { required: true }).toLowerCase();
    const key = `${req.ip}|${email}`;
    if (limiters.login.tooMany(key)) throw new HttpError(429, 'auth/too-many-requests');
    const u = db.userByEmail(email);
    const ok = await verifyPassword(pw(req.body.password), u ? u.pass_hash : DUMMY_HASH);
    if (!u || !ok) throw new HttpError(401, 'auth/invalid-credential');
    limiters.login.clear(key);
    startSession(db, res, u.uid, { secure });
    res.json(sessionPayload(db, u.uid));
  });

  r.post('/logout', (req, res) => {
    endSession(db, req, res);
    res.json({ ok: true });
  });

  return r;
}
