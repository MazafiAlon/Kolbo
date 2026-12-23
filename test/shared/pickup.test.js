import '../../src/backend/config.js'; // TZ=Asia/Jerusalem
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPickupDates, cutoffOf, dkey } from '../../src/shared/pickup.js';
import { isSale, effectivePrice } from '../../src/shared/pricing.js';
import { activePicks, pickState } from '../../src/shared/picks.js';

const settings = { pickupDays: [2, 5], cutoffHour: 20 }; // Tuesday and Friday, closes 20:00 the day before

test('pickup dates are the configured weekdays', () => {
  const now = new Date(2026, 11, 20, 9, 0); // Sunday 20.12.2026
  assert.deepEqual(openPickupDates(settings, now, 4), ['2026-12-22', '2026-12-25', '2026-12-29', '2027-01-01']);
});

test('a pickup day closes at the cutoff hour on the day before', () => {
  assert.equal(cutoffOf('2026-12-22', settings).getTime(), new Date(2026, 11, 21, 20, 0).getTime());
  const before = new Date(2026, 11, 21, 19, 59), after = new Date(2026, 11, 21, 20, 0);
  assert.equal(openPickupDates(settings, before, 1)[0], '2026-12-22');
  assert.equal(openPickupDates(settings, after, 1)[0], '2026-12-25');
});

test('dkey pads month and day', () => assert.equal(dkey(new Date(2027, 0, 5)), '2027-01-05'));

test('sale price applies only when lower than the regular price', () => {
  assert.equal(effectivePrice({ price: 10, sale: 7 }), 7);
  assert.equal(effectivePrice({ price: 10, sale: '' }), 10);
  assert.equal(effectivePrice({ price: 10, sale: 12 }), 10);
  assert.equal(isSale({ price: 10, sale: 0 }), false);
});

test('recommendation groups are shown between their dates, both days included', () => {
  const g = (starts, ends) => ({ starts, ends });
  assert.equal(pickState(g('', ''), '2027-01-10'), 'active');
  assert.equal(pickState(g('2027-01-10', '2027-01-12'), '2027-01-10'), 'active');
  assert.equal(pickState(g('2027-01-10', '2027-01-12'), '2027-01-12'), 'active');
  assert.equal(pickState(g('2027-01-10', ''), '2027-01-09'), 'upcoming');
  assert.equal(pickState(g('', '2027-01-12'), '2027-01-13'), 'ended');
  assert.deepEqual(activePicks([{ id: 1, ...g('', '') }, { id: 2, ...g('2030-01-01', '') }], '2027-01-10').map(x => x.id), [1]);
});
