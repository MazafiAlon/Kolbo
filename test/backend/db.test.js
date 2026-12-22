import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../../src/backend/db/index.js';

test('migrations run once and record the schema version', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kolbo-'));
  try {
    const path = join(dir, 'k.db');
    let db = openDb(path);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, 1);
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
