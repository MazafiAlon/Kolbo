// Billing summary: what each budget number ordered in a period. Used by the manager's "סיכום לפי תקציב" tab.

const round2 = n => Math.round(n * 100) / 100;
const byBudget = (a, b) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? a - b : a.localeCompare(b, 'he', { numeric: true }));

/**
 * Orders are counted by pickup date, inclusive. Cancelled orders never count.
 * @param {object[]} orders  orders as returned by the API (budget, name, pickup 'YYYY-MM-DD', status, est)
 * @param {{from: string, to: string, onlyCollected?: boolean, budgets?: {num: string, label: string}[]}} opts
 * @returns {{rows: {budget: string, label: string, known: boolean, names: string[], orders: object[], total: number}[],
 *            count: number, total: number, notCollected: number}}
 *   notCollected: orders in the period that count but aren't marked "נאספה" yet (or would count if they were).
 */
export function budgetReport(orders, { from, to, onlyCollected = false, budgets = [] }) {
  const labels = new Map(budgets.map(b => [String(b.num), b.label || '']));
  const live = orders.filter(o => o.pickup >= from && o.pickup <= to && o.status !== 'cancelled');
  const counted = onlyCollected ? live.filter(o => o.status === 'done') : live;

  const rows = new Map();
  for (const o of counted) {
    const budget = String(o.budget ?? '').trim();
    let r = rows.get(budget);
    if (!r) rows.set(budget, r = { budget, label: labels.get(budget) ?? '', known: labels.has(budget), names: [], orders: [], total: 0 });
    if (o.name && !r.names.includes(o.name)) r.names.push(o.name);
    r.orders.push(o);
    r.total = round2(r.total + (Number(o.est) || 0));
  }
  const list = [...rows.values()].sort((a, b) => byBudget(a.budget, b.budget));
  list.forEach(r => r.orders.sort((a, b) => a.pickup.localeCompare(b.pickup) || (a.createdAt ?? 0) - (b.createdAt ?? 0)));

  return {
    rows: list,
    count: counted.length,
    total: round2(list.reduce((s, r) => s + r.total, 0)),
    notCollected: live.filter(o => o.status !== 'done').length
  };
}
