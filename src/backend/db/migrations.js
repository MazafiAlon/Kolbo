// Schema migrations. The database's PRAGMA user_version records how many have been applied.
// To change the schema, APPEND a new entry. Never edit one that has shipped.

export const MIGRATIONS = [
  // 1: initial schema
  `
CREATE TABLE IF NOT EXISTS users (
  uid        TEXT PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash  TEXT NOT NULL,
  name       TEXT NOT NULL DEFAULT '',
  budget     TEXT NOT NULL DEFAULT '',
  phone      TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admins (
  uid   TEXT PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
  since INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  uid        TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_uid ON sessions(uid);
CREATE TABLE IF NOT EXISTS budgets (
  num    TEXT PRIMARY KEY,
  label  TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS products (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  cat      TEXT NOT NULL,
  unit     TEXT NOT NULL CHECK (unit IN ('kg','unit')),
  price    REAL NOT NULL,
  note     TEXT NOT NULL DEFAULT '',
  color    TEXT NOT NULL DEFAULT '',
  icon     TEXT NOT NULL DEFAULT '',
  photo    TEXT NOT NULL DEFAULT '',
  sale     REAL,
  promo    TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  active   INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
  id         TEXT PRIMARY KEY,
  uid        TEXT NOT NULL REFERENCES users(uid),
  name       TEXT NOT NULL,
  budget     TEXT NOT NULL,
  phone      TEXT NOT NULL DEFAULT '',
  items      TEXT NOT NULL,
  est        REAL NOT NULL,
  pickup     TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_uid ON orders(uid);
CREATE INDEX IF NOT EXISTS orders_pickup ON orders(pickup);
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`,
  // 2: recommendation groups ("המומלצים") with optional dates, replacing the per-product "featured" flag.
  //    Products that were featured become one open-ended group, so the shop looks the same after the upgrade.
  `
CREATE TABLE picks (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  products   TEXT NOT NULL DEFAULT '[]',  -- JSON array of product ids, in display order
  starts     TEXT,                        -- first day shown, YYYY-MM-DD (Israel time). NULL: no start date
  ends       TEXT,                        -- last day shown, inclusive. NULL: no end date
  sort       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
INSERT INTO picks (id, title, products, starts, ends, sort, created_at)
  SELECT 'pk-default', 'המומלצים שלנו', ids, NULL, NULL, 0, CAST(unixepoch('subsec') * 1000 AS INTEGER)
  FROM (SELECT json_group_array(id) AS ids, count(*) AS n FROM (SELECT id FROM products WHERE featured = 1 ORDER BY id))
  WHERE n > 0;
ALTER TABLE products DROP COLUMN featured;
`
];

export function migrate(db) {
  const { user_version: current } = db.prepare('PRAGMA user_version').get();
  if (current > MIGRATIONS.length) throw new Error(`Database schema v${current} is newer than this app (v${MIGRATIONS.length}). Upgrade the app.`);
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error(`Migration ${v + 1} failed: ${e.message}`);
    }
  }
}
