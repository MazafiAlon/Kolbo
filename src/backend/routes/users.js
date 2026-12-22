// User list, admin roles and password resets. Admins only.
import { Router } from 'express';
import { notFound, forbidden } from '../lib/http-error.js';
import { hashPassword, tempPassword } from '../lib/passwords.js';
import { requireAdmin } from '../middleware/session.js';

export function userRoutes({ db }) {
  const r = Router();
  r.use(requireAdmin);

  r.get('/', (_req, res) => res.json(db.users()));

  // There is no email service: the admin gets a one-time password to pass on in person or by phone.
  r.post('/:uid/reset-password', async (req, res) => {
    if (!db.user(req.params.uid)) throw notFound();
    const password = tempPassword();
    db.setPassword(req.params.uid, await hashPassword(password));
    db.deleteUserSessions(req.params.uid);
    res.json({ password });
  });

  return r;
}

export function adminRoutes({ db }) {
  const r = Router();
  r.use(requireAdmin);

  r.get('/', (_req, res) => res.json(db.adminIds()));

  r.put('/:uid', (req, res) => {
    if (!db.user(req.params.uid)) throw notFound();
    db.setAdmin(req.params.uid, true);
    res.json({ ok: true });
  });

  // Nobody can remove themselves, so there is always at least one admin.
  r.delete('/:uid', (req, res) => {
    if (req.params.uid === req.user.uid) throw forbidden('admin/self');
    db.setAdmin(req.params.uid, false);
    res.json({ ok: true });
  });

  return r;
}
