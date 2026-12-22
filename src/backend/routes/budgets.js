// Budget numbers come from the accounting office. Admins manage the table. Users may only check one number.
import { Router } from 'express';
import { badRequest } from '../lib/http-error.js';
import { str, BUDGET_RE } from '../lib/validate.js';
import { requireUser, requireAdmin } from '../middleware/session.js';

export default function budgetRoutes({ db }) {
  const r = Router();

  r.get('/:num/check', requireUser, (req, res) => res.json({ ok: db.budgetValid(req.params.num) }));

  r.get('/', requireAdmin, (_req, res) => res.json(db.budgets()));

  r.put('/:num', requireAdmin, (req, res) => {
    const num = req.params.num;
    if (!BUDGET_RE.test(num)) throw badRequest('validation', 'budget number: invalid');
    const label = req.body.label == null ? undefined : str(req.body.label, 80, 'label');
    db.saveBudget({ num, label, active: req.body.active !== false });
    res.json({ ok: true });
  });

  r.delete('/:num', requireAdmin, (req, res) => {
    db.deleteBudget(req.params.num);
    res.json({ ok: true });
  });

  // Bulk import pasted from Excel. With `replace`, numbers missing from the list are disabled, not deleted.
  r.post('/import', requireAdmin, (req, res) => {
    const list = Array.isArray(req.body.list) ? req.body.list : [];
    if (!list.length || list.length > 20_000) throw badRequest('validation', 'list: empty or too long');
    const clean = list.map(b => ({ num: str(b?.num, 30, 'num'), label: str(b?.label, 80, 'label') }));
    if (!clean.every(b => BUDGET_RE.test(b.num))) throw badRequest('validation', 'list: invalid budget number');
    db.importBudgets(clean, !!req.body.replace);
    res.json({ ok: true, count: clean.length });
  });

  return r;
}
