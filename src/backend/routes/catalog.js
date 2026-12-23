// Store settings and products. Anyone may read (the shop works without logging in). Only admins write.
import { Router } from 'express';
import { notFound } from '../lib/http-error.js';
import * as valid from '../lib/validate.js';
import { requireAdmin } from '../middleware/session.js';
import { activePicks } from '../../shared/picks.js';
import { dkey } from '../../shared/pickup.js';

export function settingsRoutes({ db }) {
  const r = Router();
  r.get('/', (_req, res) => res.json(db.settings()));
  r.put('/', requireAdmin, (req, res) => {
    const s = valid.settings(req.body);
    db.saveSettings(s);
    res.json(s);
  });
  return r;
}

export function productRoutes({ db }) {
  const r = Router();

  // Customers and guests only see active products. Admins see all of them, to manage them.
  r.get('/', (req, res) => res.json(db.products({ activeOnly: !req.user?.admin })));

  r.post('/', requireAdmin, (req, res) => {
    const id = db.saveProduct(valid.product(req.body));
    res.status(201).json(db.product(id));
  });

  r.put('/:id', requireAdmin, (req, res) => {
    if (!db.product(req.params.id)) throw notFound();
    db.saveProduct({ ...valid.product(req.body), id: req.params.id });
    res.json(db.product(req.params.id));
  });

  r.delete('/:id', requireAdmin, (req, res) => {
    db.deleteProduct(req.params.id);
    res.json({ ok: true });
  });

  // Loads (or restores) the 22 sample products. Existing products with other ids are kept.
  r.post('/seed', requireAdmin, (_req, res) => {
    db.seedProducts();
    res.json(db.products());
  });

  return r;
}

// Recommendation groups ("המומלצים"). Customers and guests get only the groups shown today; admins get all of them.
export function pickRoutes({ db }) {
  const r = Router();
  const valid_ = b => valid.pick(b, id => !!db.product(id));

  r.get('/', (req, res) => {
    const all = db.picks();
    res.json(req.user?.admin ? all : activePicks(all, dkey(new Date())));
  });

  r.post('/', requireAdmin, (req, res) => {
    const id = db.savePick(valid_(req.body));
    res.status(201).json(db.pick(id));
  });

  r.put('/:id', requireAdmin, (req, res) => {
    if (!db.pick(req.params.id)) throw notFound();
    db.savePick({ ...valid_(req.body), id: req.params.id });
    res.json(db.pick(req.params.id));
  });

  r.delete('/:id', requireAdmin, (req, res) => {
    db.deletePick(req.params.id);
    res.json({ ok: true });
  });

  return r;
}
