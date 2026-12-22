// Fills an EMPTY database with the demo data from the original prototype:
// a manager, four customers (password 123456), sample budgets, products and orders.
// Usage: npm run seed:demo   (refuses to run if the database already has users)
import { config } from '../src/backend/config.js';
import { openDb } from '../src/backend/db/index.js';
import { hashPassword } from '../src/backend/lib/passwords.js';
import { SEED_BUDGETS, DEFAULT_SETTINGS } from '../src/backend/db/seed-data.js';
import { openPickupDates, dkey } from '../src/shared/pickup.js';
import { effectivePrice } from '../src/shared/pricing.js';

const db = openDb(config.dbPath);
if (db.users().length) {
  console.error(`${config.dbPath} already has users. Demo data is only loaded into an empty database.`);
  process.exit(1);
}

const pass = await hashPassword('123456');
const people = [
  ['manager@demo.co.il', 'מנהל הכלבו', '', ''],
  ['dana@demo.co.il', 'דנה לוי', '1042', '050-1234567'],
  ['yossi@demo.co.il', 'יוסי כהן', '1187', '052-7654321'],
  ['miri@demo.co.il', 'מירי אברהם', '1003', ''],
  ['avi@demo.co.il', 'אבי מזרחי', '1215', '054-1112233']
];

db.transaction(() => {
  db.saveSettings(DEFAULT_SETTINGS);
  SEED_BUDGETS.forEach(b => db.saveBudget(b));
  db.seedProducts();
  const users = people.map(([email, name, budget, phone]) => ({ uid: db.createUser({ email, passHash: pass, name, budget, phone }), name, budget, phone }));
  db.setAdmin(users[0].uid, true);

  const it = (id, qty) => { const p = db.product(id); return { pid: id, name: p.name, unit: p.unit, note: p.note, qty, price: effectivePrice(p) }; };
  const next = openPickupDates(DEFAULT_SETTINGS, new Date(), 1)[0];
  const past = new Date(); past.setDate(past.getDate() - 5);
  const mk = (u, items, status, pickup, note = '') => {
    const now = Date.now() - Math.floor(Math.random() * 864e5);
    db.createOrder({ uid: u.uid, name: u.name, budget: u.budget, phone: u.phone, items, pickup, note, status,
      est: Math.round(items.reduce((s, i) => s + i.qty * i.price, 0) * 100) / 100, createdAt: now, updatedAt: now });
  };
  mk(users[1], [it('p1', 2), it('p2', 1.5), it('p12', 1), it('p19', 2)], 'new', next, 'עגבניות לא בשלות מדי בבקשה');
  mk(users[2], [it('p1', 1), it('p6', 3), it('p5', 1), it('p13', 2)], 'prep', next);
  mk(users[3], [it('p11', 1.5), it('p17', 4), it('p22', 1)], 'ready', next);
  mk(users[4], [it('p2', 2), it('p3', 1), it('p10', 2), it('p20', 1)], 'new', next);
  mk(users[1], [it('p11', 1), it('p4', 1)], 'done', dkey(past));
});

console.log(`Demo data loaded into ${config.dbPath}.
  Manager:  manager@demo.co.il / 123456
  Customer: dana@demo.co.il / 123456`);
db.close();
