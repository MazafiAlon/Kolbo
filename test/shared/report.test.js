import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetReport } from '../../src/shared/report.js';

const o = (id, budget, pickup, status, est, name = 'א') => ({ id, budget, pickup, status, est, name, createdAt: 0 });
const orders = [
  o('1', '1042', '2027-01-05', 'done', 100.5, 'דנה'),
  o('2', '1042', '2027-01-19', 'ready', 20.25, 'יוסי'),
  o('3', '24', '2027-01-08', 'done', 10.1),
  o('4', '24', '2027-01-30', 'cancelled', 999),
  o('5', '700', '2026-12-31', 'done', 5),   // before the period
  o('6', '700', '2027-02-01', 'done', 5),   // after the period
  o('7', '9', '2027-01-31', 'new', 0.2)     // last day counts
];
const budgets = [{ num: '1042', label: 'משפחת לוי' }, { num: '24', label: '' }];
const period = { from: '2027-01-01', to: '2027-01-31', budgets };

test('sums each budget number over the period, by pickup date, without cancelled orders', () => {
  const r = budgetReport(orders, period);
  assert.deepEqual(r.rows.map(x => [x.budget, x.orders.length, x.total]), [['9', 1, 0.2], ['24', 1, 10.1], ['1042', 2, 120.75]]);
  assert.equal(r.count, 4);
  assert.equal(r.total, 131.05);
  assert.equal(r.notCollected, 2); // orders 2 and 7
});

test('names come from the budget table; unknown numbers are flagged; orderer names are kept', () => {
  const [nine, , levi] = budgetReport(orders, period).rows;
  assert.equal(levi.label, 'משפחת לוי');
  assert.deepEqual(levi.names, ['דנה', 'יוסי']);
  assert.equal(nine.known, false);
});

test('only collected orders, when asked', () => {
  const r = budgetReport(orders, { ...period, onlyCollected: true });
  assert.deepEqual(r.rows.map(x => [x.budget, x.total]), [['24', 10.1], ['1042', 100.5]]);
  assert.equal(r.notCollected, 2);
});
