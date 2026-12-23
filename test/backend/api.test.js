import '../../src/backend/config.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../../src/backend/db/index.js';
import { createApp } from '../../src/backend/app.js';
import { hashPassword } from '../../src/backend/lib/passwords.js';
import { dkey, openPickupDates } from '../../src/shared/pickup.js';
import { SEED_BUDGETS } from '../../src/backend/db/seed-data.js';

let server, base, db;

/** A tiny client with its own cookie jar, so each test user has a separate session. */
function client() {
  let cookie = '';
  const call = async (method, path, body, headers = {}) => {
    const r = await fetch(base + '/api' + path, {
      method,
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json() };
  };
  return {
    get: p => call('GET', p), post: (p, b = {}, h) => call('POST', p, b, h), put: (p, b = {}) => call('PUT', p, b),
    patch: (p, b) => call('PATCH', p, b), del: p => call('DELETE', p)
  };
}

const signup = (c, email, budget = '1042') => c.post('/auth/signup', { email, password: 'secret1', name: 'לקוח ' + email, budget });
const nextPickup = () => openPickupDates(db.settings())[0];

before(async () => {
  db = openDb(':memory:');
  db.seedProducts();
  SEED_BUDGETS.forEach(b => db.saveBudget(b));
  db.setAdmin(db.createUser({ email: 'boss@test.local', passHash: await hashPassword('admin123'), name: 'מנהל' }), true);
  server = createApp({ db }).listen(0);
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); db.close(); });

test('guests can browse but not read private data', async () => {
  const g = client();
  assert.equal((await g.get('/settings')).status, 200);
  assert.equal((await g.get('/products')).body.length, 22);
  assert.equal((await g.get('/me')).body.user, null);
  assert.equal((await g.get('/orders')).status, 401);
  assert.equal((await g.get('/budgets')).status, 401);
  assert.equal((await g.get('/budgets/1042/check')).status, 401);
});

test('sign-up requires an active budget number', async () => {
  const c = client();
  assert.equal((await signup(c, 'x@test.local', '9999')).body.error.code, 'budget/not-found');
  assert.equal((await signup(c, 'x@test.local', '1120')).body.error.code, 'budget/not-found'); // disabled
  const ok = await signup(c, 'x@test.local');
  assert.equal(ok.status, 201);
  assert.equal(ok.body.profile.budget, '1042');
  assert.equal(ok.body.admin, false);
  assert.equal((await signup(client(), 'X@test.local')).body.error.code, 'auth/email-already-in-use');
});

test('login: wrong password is rejected, right one works', async () => {
  const c = client();
  assert.equal((await c.post('/auth/login', { email: 'boss@test.local', password: 'nope' })).status, 401);
  const ok = await c.post('/auth/login', { email: 'BOSS@test.local', password: 'admin123' });
  assert.equal(ok.body.admin, true);
  assert.equal((await c.post('/auth/logout')).status, 200);
  assert.equal((await c.get('/me')).body.user, null);
});

test('customers cannot use admin endpoints but may check one budget', async () => {
  const c = client(); await signup(c, 'nosy@test.local');
  assert.equal((await c.get('/budgets/1187/check')).body.ok, true);
  assert.equal((await c.get('/budgets/1120/check')).body.ok, false);
  for (const [m, p] of [['get', '/budgets'], ['get', '/users'], ['get', '/orders'], ['put', '/settings'], ['post', '/products'], ['put', '/admins/whoever']])
    assert.equal((await c[m](p, m === 'get' ? undefined : {})).status, 403, `${m} ${p}`);
});

test('orders: the server sets names and prices from the catalog', async () => {
  const c = client(); await signup(c, 'buyer@test.local');
  const r = await c.post('/orders', {
    budget: '1042', pickup: nextPickup(), note: 'בלי שקית',
    items: [{ pid: 'p2', qty: 1.5, price: 0.01, name: 'hacked' }, { pid: 'p17', qty: 2 }, { pid: 'p2', qty: 0.5 }]
  });
  assert.equal(r.status, 201);
  const cucumber = r.body.items.find(i => i.pid === 'p2');
  assert.deepEqual([cucumber.name, cucumber.qty, cucumber.price], ['מלפפון', 2, 5.5]); // merged, sale price
  assert.equal(r.body.est, 2 * 5.5 + 2 * 3.5);
  assert.equal(r.body.status, 'new');
});

test('orders: bad input is rejected', async () => {
  const c = client(); await signup(c, 'bad@test.local');
  const ok = { budget: '1042', pickup: nextPickup(), items: [{ pid: 'p1', qty: 1 }] };
  const code = async b => (await c.post('/orders', { ...ok, ...b })).body.error?.code;
  assert.equal(await code({ pickup: '2000-01-04' }), 'order/closed-date');
  assert.equal(await code({ budget: '1120' }), 'budget/not-found');
  assert.equal(await code({ items: [] }), 'order/empty');
  assert.equal(await code({ items: [{ pid: 'nope', qty: 1 }] }), 'order/unavailable');
  assert.equal(await code({ items: [{ pid: 'p1', qty: 0.3 }] }), 'validation'); // kg goes in 0.5 steps
  assert.equal(await code({ items: [{ pid: 'p17', qty: 1.5 }] }), 'validation'); // units are whole
  db.saveProduct({ ...db.product('p3'), active: false });
  assert.equal(await code({ items: [{ pid: 'p3', qty: 1 }] }), 'order/unavailable');
  db.saveProduct({ ...db.product('p3'), active: true });
});

test('customers see and cancel only their own orders', async () => {
  const a = client(), b = client();
  await signup(a, 'a@test.local'); await signup(b, 'b@test.local', '1187');
  const o = (await a.post('/orders', { budget: '1042', pickup: nextPickup(), items: [{ pid: 'p1', qty: 1 }] })).body;
  assert.equal((await b.get('/orders/mine')).body.length, 0);
  assert.equal((await b.patch('/orders/' + o.id, { status: 'cancelled' })).status, 404);
  assert.equal((await a.patch('/orders/' + o.id, { status: 'done' })).body.error.code, 'order/cannot-cancel');
  assert.equal((await a.patch('/orders/' + o.id, { status: 'cancelled' })).body.status, 'cancelled');
  assert.equal((await a.patch('/orders/' + o.id, { status: 'new' })).status, 403);
});

test('admin manages orders, products, budgets and roles', async () => {
  const adm = client(); await adm.post('/auth/login', { email: 'boss@test.local', password: 'admin123' });
  const c = client(); const me = (await signup(c, 'promote@test.local')).body;
  const o = (await c.post('/orders', { budget: '1042', pickup: nextPickup(), items: [{ pid: 'p1', qty: 1 }] })).body;

  assert.equal((await adm.patch('/orders/' + o.id, { status: 'prep' })).body.status, 'prep');
  assert.equal((await c.patch('/orders/' + o.id, { status: 'cancelled' })).status, 403); // no longer "new"

  const p = (await adm.post('/products', { name: 'שום', cat: 'ירקות', unit: 'unit', price: 3, note: 'ראש' })).body;
  assert.equal((await adm.put('/products/' + p.id, { ...p, price: 3.5, active: false })).body.price, 3.5);
  assert.ok(!(await c.get('/products')).body.some(x => x.id === p.id)); // hidden from customers
  assert.ok((await adm.get('/products')).body.some(x => x.id === p.id));

  await adm.post('/budgets/import', { list: [{ num: '1042', label: '' }, { num: '2000', label: 'חדש' }], replace: true });
  const budgets = (await adm.get('/budgets')).body;
  assert.equal(budgets.find(b => b.num === '1042').label, 'משפחת לוי'); // empty label keeps the old one
  assert.equal(budgets.find(b => b.num === '1187').active, false); // not in the new list
  await adm.post('/budgets/import', { list: SEED_BUDGETS.filter(b => b.active) });

  const self = (await adm.get('/me')).body.user.uid;
  assert.equal((await adm.del('/admins/' + self)).body.error.code, 'admin/self');
  await adm.put('/admins/' + me.user.uid);
  assert.equal((await c.get('/me')).body.admin, true);
  await adm.del('/admins/' + me.user.uid);
  assert.equal((await c.get('/me')).body.admin, false);
});

test('recommendation groups: shown to customers only between their dates', async () => {
  const adm = client(); await adm.post('/auth/login', { email: 'boss@test.local', password: 'admin123' });
  const guest = client();
  const today = dkey(new Date()), day = n => { const d = new Date(); d.setDate(d.getDate() + n); return dkey(d); };

  // the sample catalog comes with one open-ended group
  assert.deepEqual((await guest.get('/picks')).body.map(g => [g.title, g.products]), [['המומלצים שלנו', ['p1', 'p10', 'p17', 'p22']]]);

  const later = (await adm.post('/picks', { title: 'פירות החורף', products: ['p13', 'p14'], starts: day(3), ends: day(10) })).body;
  const now = (await adm.post('/picks', { title: 'לשבת', products: ['p2', 'p2', 'p19'], starts: today, ends: today })).body;
  assert.deepEqual(now.products, ['p2', 'p19']); // duplicates dropped
  const shown = (await guest.get('/picks')).body.map(g => g.title);
  assert.ok(shown.includes('לשבת') && !shown.includes('פירות החורף'));
  assert.equal((await adm.get('/picks')).body.length, 3); // admins see planned groups too

  // move it to today: it shows up without any other change
  await adm.put('/picks/' + later.id, { ...later, starts: '', ends: today });
  assert.ok((await guest.get('/picks')).body.some(g => g.id === later.id));

  assert.equal((await adm.post('/picks', { title: 'x', products: ['nope'] })).status, 400);
  assert.equal((await adm.post('/picks', { title: 'x', products: [], starts: day(2), ends: day(1) })).status, 400);
  assert.equal((await adm.post('/picks', { title: '', products: [] })).status, 400);
  assert.equal((await guest.post('/picks', { title: 'x', products: [] })).status, 401);

  // deleting a product takes it out of its groups
  const tmp = (await adm.post('/products', { name: 'זמני', cat: 'ירקות', unit: 'unit', price: 1 })).body;
  await adm.put('/picks/' + now.id, { ...now, products: [...now.products, tmp.id] });
  await adm.del('/products/' + tmp.id);
  assert.deepEqual((await adm.get('/picks')).body.find(g => g.id === now.id).products, ['p2', 'p19']);

  await adm.del('/picks/' + now.id); await adm.del('/picks/' + later.id);
  assert.equal((await adm.get('/picks')).body.length, 1);
});

test('password reset by admin, then change by the user', async () => {
  const adm = client(); await adm.post('/auth/login', { email: 'boss@test.local', password: 'admin123' });
  const c = client(); const { user } = (await signup(c, 'forgot@test.local')).body;
  const { password } = (await adm.post(`/users/${user.uid}/reset-password`)).body;
  assert.equal((await c.get('/me')).body.user, null); // old sessions are signed out
  assert.equal((await c.post('/auth/login', { email: 'forgot@test.local', password: 'secret1' })).status, 401);
  assert.equal((await c.post('/auth/login', { email: 'forgot@test.local', password })).status, 200);
  assert.equal((await c.put('/me/password', { current: 'wrong', password: 'newpass1' })).body.error.code, 'auth/wrong-current');
  assert.equal((await c.put('/me/password', { current: password, password: 'newpass1' })).status, 200);
  assert.equal((await c.get('/me')).body.user.uid, user.uid); // still signed in on this device
});

test('health check and frontend are served', async () => {
  assert.deepEqual(await (await fetch(base + '/healthz')).json(), { ok: true });
  const html = await fetch(base + '/');
  assert.match(html.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(await html.text(), /type="module" src="\/js\/main.js"/);
  assert.equal((await fetch(base + '/shared/pickup.js')).status, 200);
  assert.equal((await fetch(base + '/api/nope')).status, 404);
});

test('cross-site writes are blocked', async () => {
  const c = client();
  const r = await c.post('/auth/login', { email: 'boss@test.local', password: 'admin123' }, { Origin: 'https://evil.example' });
  assert.equal(r.status, 403);
});
