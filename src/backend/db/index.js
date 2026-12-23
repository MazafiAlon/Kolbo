import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DEFAULT_SETTINGS, SEED_PICKS, SEED_PRODUCTS } from './seed-data.js';
import { migrate } from './migrations.js';


export const newId = prefix => prefix + Date.now().toString(36) + randomBytes(5).toString('hex');

const productOut = r => ({
  id: r.id, name: r.name, cat: r.cat, unit: r.unit, price: r.price, note: r.note, color: r.color,
  icon: r.icon, photo: r.photo, sale: r.sale ?? '', promo: r.promo, active: !!r.active
});
const orderOut = r => ({
  id: r.id, uid: r.uid, name: r.name, budget: r.budget, phone: r.phone, items: JSON.parse(r.items),
  est: r.est, pickup: r.pickup, note: r.note, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at
});
const pickOut = r => ({
  id: r.id, title: r.title, products: JSON.parse(r.products), starts: r.starts ?? '', ends: r.ends ?? '', sort: r.sort
});
const userOut = r => r && ({ uid: r.uid, email: r.email, name: r.name, budget: r.budget, phone: r.phone, createdAt: r.created_at });

/**
 * Opens (creating and migrating if needed) the SQLite database and returns the data-access API.
 * Every SQL statement in the app lives in this file.
 */
export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);

  const q = sql => db.prepare(sql);
  let depth = 0; // nested calls join the outer transaction
  const tx = fn => {
    if (depth) return fn();
    db.exec('BEGIN'); depth++;
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth--; }
  };
  const putProduct = q(`INSERT INTO products (id,name,cat,unit,price,note,color,icon,photo,sale,promo,active)
    VALUES (:id,:name,:cat,:unit,:price,:note,:color,:icon,:photo,:sale,:promo,:active)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, cat=excluded.cat, unit=excluded.unit, price=excluded.price,
      note=excluded.note, color=excluded.color, icon=excluded.icon, photo=excluded.photo, sale=excluded.sale,
      promo=excluded.promo, active=excluded.active`);
  const productRow = p => ({
    id: p.id, name: p.name, cat: p.cat, unit: p.unit, price: p.price, note: p.note || '', color: p.color || '',
    icon: p.icon || '', photo: p.photo || '', sale: p.sale === '' || p.sale == null ? null : p.sale,
    promo: p.promo || '', active: p.active === false ? 0 : 1
  });

  function savePick(g) {
    const id = g.id || newId('pk');
    q(`INSERT INTO picks (id,title,products,starts,ends,sort,created_at) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, products=excluded.products, starts=excluded.starts,
         ends=excluded.ends, sort=excluded.sort`)
      .run(id, g.title, JSON.stringify(g.products || []), g.starts || null, g.ends || null, g.sort || 0, Date.now());
    return id;
  }

  return {
    raw: db,
    close: () => db.close(),
    transaction: tx,

    /* ---------- users and sessions ---------- */
    userByEmail: email => q('SELECT * FROM users WHERE email = ?').get(String(email).trim()),
    user: uid => userOut(q('SELECT * FROM users WHERE uid = ?').get(uid)),
    users: () => q('SELECT * FROM users ORDER BY created_at').all().map(userOut),
    createUser({ email, passHash, name = '', budget = '', phone = '' }) {
      const uid = newId('u');
      q('INSERT INTO users (uid,email,pass_hash,name,budget,phone,created_at) VALUES (?,?,?,?,?,?,?)')
        .run(uid, email.trim(), passHash, name, budget, phone, Date.now());
      return uid;
    },
    updateProfile(uid, { name, budget, phone }) {
      q('UPDATE users SET name = COALESCE(?, name), budget = COALESCE(?, budget), phone = COALESCE(?, phone) WHERE uid = ?')
        .run(name ?? null, budget ?? null, phone ?? null, uid);
    },
    setPassword: (uid, passHash) => q('UPDATE users SET pass_hash = ? WHERE uid = ?').run(passHash, uid),

    createSession: (tokenHash, uid, expiresAt) =>
      q('INSERT INTO sessions (token_hash,uid,expires_at) VALUES (?,?,?)').run(tokenHash, uid, expiresAt),
    sessionUser: (tokenHash, now) =>
      q('SELECT u.uid, u.email FROM sessions s JOIN users u ON u.uid = s.uid WHERE s.token_hash = ? AND s.expires_at > ?').get(tokenHash, now),
    deleteSession: tokenHash => q('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash),
    deleteUserSessions: uid => q('DELETE FROM sessions WHERE uid = ?').run(uid),
    purgeSessions: now => q('DELETE FROM sessions WHERE expires_at <= ?').run(now),

    /* ---------- admins ---------- */
    isAdmin: uid => !!q('SELECT 1 FROM admins WHERE uid = ?').get(uid),
    adminIds: () => q('SELECT uid FROM admins').all().map(r => r.uid),
    setAdmin(uid, on) {
      if (on) q('INSERT OR IGNORE INTO admins (uid,since) VALUES (?,?)').run(uid, Date.now());
      else q('DELETE FROM admins WHERE uid = ?').run(uid);
    },

    /* ---------- budgets ---------- */
    budgets: () => q('SELECT * FROM budgets').all().map(b => ({ num: b.num, label: b.label, active: !!b.active })),
    budgetValid(num) {
      const b = q('SELECT active FROM budgets WHERE num = ?').get(String(num ?? '').trim());
      return !!b && !!b.active;
    },
    saveBudget({ num, label, active }) {
      q(`INSERT INTO budgets (num,label,active) VALUES (?,?,?)
         ON CONFLICT(num) DO UPDATE SET label = COALESCE(?, label), active = excluded.active`)
        .run(num, label ?? '', active === false ? 0 : 1, label ?? null);
    },
    deleteBudget: num => q('DELETE FROM budgets WHERE num = ?').run(num),
    importBudgets(list, replace) {
      tx(() => {
        if (replace) {
          const keep = new Set(list.map(b => b.num));
          for (const { num } of q('SELECT num FROM budgets WHERE active = 1').all())
            if (!keep.has(num)) q('UPDATE budgets SET active = 0 WHERE num = ?').run(num);
        }
        const up = q(`INSERT INTO budgets (num,label,active) VALUES (?,?,1)
          ON CONFLICT(num) DO UPDATE SET active = 1, label = CASE WHEN excluded.label = '' THEN label ELSE excluded.label END`);
        for (const b of list) up.run(b.num, b.label || '');
      });
    },

    /* ---------- products ---------- */
    products: ({ activeOnly = false } = {}) =>
      q(`SELECT * FROM products ${activeOnly ? 'WHERE active = 1' : ''}`).all().map(productOut),
    product: id => { const r = q('SELECT * FROM products WHERE id = ?').get(id); return r ? productOut(r) : null; },
    saveProduct(p) {
      const id = p.id || newId('p');
      putProduct.run(productRow({ ...p, id }));
      return id;
    },
    deleteProduct: id => tx(() => {
      q('DELETE FROM products WHERE id = ?').run(id);
      // and take it out of every recommendation group
      q(`UPDATE picks SET products = (SELECT json_group_array(j.value) FROM json_each(picks.products) j WHERE j.value <> ?1)
         WHERE EXISTS (SELECT 1 FROM json_each(picks.products) WHERE value = ?1)`).run(id);
    }),
    seedProducts: () => tx(() => {
      SEED_PRODUCTS.forEach(p => putProduct.run(productRow(p)));
      if (!q('SELECT 1 FROM picks LIMIT 1').get()) SEED_PICKS.forEach(g => savePick(g));
    }),

    /* ---------- recommendation groups (המומלצים) ---------- */
    picks: () => q('SELECT * FROM picks ORDER BY sort, created_at').all().map(pickOut),
    pick: id => { const r = q('SELECT * FROM picks WHERE id = ?').get(id); return r ? pickOut(r) : null; },
    savePick: g => savePick(g),
    deletePick: id => q('DELETE FROM picks WHERE id = ?').run(id),

    /* ---------- settings ---------- */
    settings() {
      const r = q("SELECT value FROM settings WHERE key = 'store'").get();
      return { ...DEFAULT_SETTINGS, ...(r ? JSON.parse(r.value) : {}) };
    },
    saveSettings: s => q("INSERT INTO settings (key,value) VALUES ('store',?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(JSON.stringify(s)),

    /* ---------- orders ---------- */
    order: id => { const r = q('SELECT * FROM orders WHERE id = ?').get(id); return r ? orderOut(r) : null; },
    ordersByUser: uid => q('SELECT * FROM orders WHERE uid = ? ORDER BY created_at DESC').all(uid).map(orderOut),
    allOrders: () => q('SELECT * FROM orders ORDER BY created_at DESC').all().map(orderOut),
    createOrder(o) {
      const id = newId('o');
      q(`INSERT INTO orders (id,uid,name,budget,phone,items,est,pickup,note,status,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, o.uid, o.name, o.budget, o.phone, JSON.stringify(o.items), o.est, o.pickup, o.note, o.status, o.createdAt, o.updatedAt);
      return id;
    },
    setOrderStatus: (id, status) => q('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(status, Date.now(), id)
  };
}
