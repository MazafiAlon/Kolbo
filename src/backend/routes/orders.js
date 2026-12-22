import { Router } from 'express';
import { badRequest, notFound, forbidden } from '../lib/http-error.js';
import { str, num, round2 } from '../lib/validate.js';
import { requireUser, requireAdmin } from '../middleware/session.js';
import { openPickupDates, cutoffOf, isDateKey } from '../../shared/pickup.js';
import { effectivePrice } from '../../shared/pricing.js';

export const STATUSES = ['new', 'prep', 'ready', 'done', 'cancelled'];
const MAX_LINES = 99;
const MAX_QTY = 100;

/**
 * Turns the browser's [{pid, qty}] into order lines. Names, units and prices come from the
 * catalog, never from the request, so a customer can't change what they pay.
 */
function buildItems(db, raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_LINES) throw badRequest('order/empty');
  const qtyById = new Map();
  for (const it of raw) {
    const id = str(it?.pid, 60, 'pid', { required: true });
    qtyById.set(id, round2((qtyById.get(id) || 0) + num(it.qty, 'qty', { min: 0.01, max: MAX_QTY })));
  }
  return [...qtyById].map(([id, qty]) => {
    const p = db.product(id);
    if (!p || !p.active) throw badRequest('order/unavailable', `product ${id} is not available`);
    const step = p.unit === 'kg' ? 0.5 : 1; // same steps as the +/- buttons
    if (Math.abs(qty / step - Math.round(qty / step)) > 1e-9) throw badRequest('validation', `qty for ${p.name}: invalid step`);
    return { pid: p.id, name: p.name, unit: p.unit, note: p.note, qty, price: effectivePrice(p) };
  });
}

export default function orderRoutes({ db }) {
  const r = Router();

  r.get('/mine', requireUser, (req, res) => res.json(db.ordersByUser(req.user.uid)));
  r.get('/', requireAdmin, (_req, res) => res.json(db.allOrders()));

  r.post('/', requireUser, (req, res) => {
    const budget = str(req.body.budget, 30, 'budget', { required: true });
    const pickup = req.body.pickup;
    const note = str(req.body.note, 500, 'note');
    if (!db.budgetValid(budget)) throw badRequest('budget/not-found');
    if (!isDateKey(pickup) || !openPickupDates(db.settings()).includes(pickup)) throw badRequest('order/closed-date');
    const items = buildItems(db, req.body.items);

    const u = db.user(req.user.uid);
    const now = Date.now();
    const id = db.createOrder({
      uid: u.uid, name: u.name || u.email, budget, phone: u.phone, items,
      est: round2(items.reduce((s, i) => s + i.qty * i.price, 0)),
      pickup, note, status: 'new', createdAt: now, updatedAt: now
    });
    res.status(201).json(db.order(id));
  });

  // Admins may set any status. A customer may only cancel their own order while it is "new" and before the cutoff.
  r.patch('/:id', requireUser, (req, res) => {
    const o = db.order(req.params.id);
    if (!o || (!req.user.admin && o.uid !== req.user.uid)) throw notFound(); // don't reveal others' orders
    const status = req.body.status;
    if (!STATUSES.includes(status)) throw badRequest('validation', 'status: invalid');
    if (!req.user.admin) {
      const canCancel = o.status === 'new' && status === 'cancelled' && new Date() < cutoffOf(o.pickup, db.settings());
      if (!canCancel) throw forbidden('order/cannot-cancel');
    }
    db.setOrderStatus(o.id, status);
    res.json(db.order(o.id));
  });

  return r;
}
