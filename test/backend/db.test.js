import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../../src/backend/db/index.js';
import { MIGRATIONS, migrate } from '../../src/backend/db/migrations.js';

test('migrations run once and record the schema version', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kolbo-'));
  try {
    const path = join(dir, 'k.db');
    let db = openDb(path);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, 2);
    db.saveBudget({ num: '1', label: 'x', active: true });
    db.close();
    db = openDb(path); // reopening must keep the data
    assert.equal(db.budgets().length, 1);
    db.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a database from a newer app version is refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kolbo-'));
  try {
    const path = join(dir, 'k.db');
    const db = openDb(path);
    db.raw.exec('PRAGMA user_version = 99');
    db.close();
    assert.throws(() => openDb(path), /newer than this app/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('budget import with replace disables missing numbers and keeps labels', () => {
  const db = openDb(':memory:');
  db.saveBudget({ num: 'a', label: 'Alpha', active: true });
  db.saveBudget({ num: 'b', label: 'Beta', active: true });
  db.importBudgets([{ num: 'a', label: '' }, { num: 'c', label: 'Gamma' }], true);
  const by = Object.fromEntries(db.budgets().map(b => [b.num, b]));
  assert.deepEqual([by.a.label, by.a.active, by.b.active, by.c.active], ['Alpha', true, false, true]);
  db.close();
});

test('upgrading from v1 turns featured products into one recommendation group', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kolbo-'));
  try {
    const path = join(dir, 'k.db');
    // a v1 database, as the first release created it
    const old = new DatabaseSync(path);
    old.exec(MIGRATIONS[0]);
    old.exec(`PRAGMA user_version = 1;
      INSERT INTO products (id,name,cat,unit,price,featured) VALUES ('a','א','ירקות','kg',1,1), ('b','ב','ירקות','kg',1,0), ('c','ג','ירקות','kg',1,1);`);
    old.close();

    const db = openDb(path);
    assert.deepEqual(db.picks().map(g => [g.title, g.products, g.starts, g.ends]), [['המומלצים שלנו', ['a', 'c'], '', '']]);
    assert.ok(!db.raw.prepare('PRAGMA table_info(products)').all().some(c => c.name === 'featured'));
    assert.equal(db.products().length, 3);
    db.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('upgrading from v1 with no featured products creates no group', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(MIGRATIONS[0]); db.exec('PRAGMA user_version = 1');
  migrate(db);
  assert.equal(db.prepare('SELECT count(*) n FROM picks').get().n, 0);
  db.close();
});
