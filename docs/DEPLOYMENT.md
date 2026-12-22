# Deployment

The app is one Node.js process and one SQLite file. Any host works if it:

1. runs **Node 22.13+** (or Docker),
2. has a **persistent disk** for the database file, and
3. puts **HTTPS** in front of it. Login cookies are HTTPS-only in production.

Run a single instance. SQLite and the in-memory login rate limiter assume one process.

## Option A: Docker (recommended)

```bash
cp .env.example .env            # set NODE_ENV=production, TRUST_PROXY=1 if behind a proxy
docker compose up -d --build
docker compose exec app node --disable-warning=ExperimentalWarning scripts/create-admin.js manager@example.com 'strong-pass' "מנהל הכלבו"
```

- The database is on the `kolbo-data` volume, at `/data/kolbo.db` inside the container.
- The container has a health check at `GET /healthz`.
- To upgrade: `git pull && docker compose up -d --build`. Schema migrations run automatically on start.

HTTPS in front with [Caddy](https://caddyserver.com) (automatic certificates):

```
kolbo.example.org {
    reverse_proxy localhost:3000
}
```

…and set `TRUST_PROXY=1` in `.env`.

## Option B: a platform (Render, Railway, Fly.io…)

Deploy from the Dockerfile and attach a persistent volume mounted at `/data`.
Set `NODE_ENV=production` and `TRUST_PROXY=1`. Use `/healthz` as the health-check path.
These platforms provide HTTPS. Create the first manager from the platform's shell with the `create-admin` command above.

Without a persistent volume, every deploy starts with an empty database.

## Option C: plain Node on a server

```bash
npm ci --omit=dev
NODE_ENV=production TRUST_PROXY=1 DB_PATH=/var/lib/kolbo/kolbo.db npm start
```

Keep it running with systemd or pm2, and put nginx or Caddy in front for HTTPS.

## Backups

All data is in `DB_PATH` (plus `-wal`/`-shm` files while the app runs). Make a consistent copy while it's running:

```bash
sqlite3 /data/kolbo.db ".backup '/backups/kolbo-$(date +%F).db'"
# or, with Docker:
docker compose exec app node -e "new (require('node:sqlite').DatabaseSync)('/data/kolbo.db').exec(\"VACUUM INTO '/data/backup.db'\")"
```

Run it daily (cron) and keep copies somewhere else. To restore: stop the app, replace the file, start it again.

## Checklist before going live

- [ ] `NODE_ENV=production`, HTTPS in front, `TRUST_PROXY` set if there's a proxy
- [ ] First manager created, demo data **not** loaded
- [ ] Budget numbers imported (מספרי תקציב ← ייבוא)
- [ ] Settings filled in: pickup days and hours, cutoff, WhatsApp number, address
- [ ] Products and prices checked
- [ ] Daily backup scheduled
