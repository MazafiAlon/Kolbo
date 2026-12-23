# Deployment

The app is one Node.js process and one SQLite file. That file holds everything: products (units, prices,
weekly deals), orders and their statuses, budget numbers, users and settings. Any host works if it:

1. runs **Node 22.13+** (or Docker),
2. has a **persistent disk** for the database file, and
3. puts **HTTPS** in front of it. Login cookies are HTTPS-only in production.

Run a **single instance**. SQLite and the in-memory login rate limiter assume one process.

Orders keep their own copy of each item's name, unit, quantity and price. Changing or deleting a product later
never changes orders that were already placed.

## Option A: Fly.io (recommended)

What you get: a small always-available server, a permanent 1 GB disk for the database, HTTPS at
`https://<app>.fly.dev`, daily disk snapshots, and (optionally) continuous backup to Cloudflare R2.
Expected cost is about $2/month, which the Fly free plan's monthly usage allowance covers.
Fly asks for a credit card when you sign up.

The configuration is in [fly.toml](../fly.toml): Frankfurt region, 256 MB machine, volume `kolbo_data` mounted
at `/data`, health check on `/healthz`. When nobody uses the site, the machine stops; the next visit starts it in
about 1–2 seconds. To keep it always on, set `auto_stop_machines = "off"` and `min_machines_running = 1`.

### First deploy

```bash
brew install flyctl                 # or see https://fly.io/docs/flyctl/install/
fly auth signup                     # or: fly auth login. Add a card in the dashboard.

# App names are global on Fly. If "kolbo-orhaner" is taken, pick another and change `app` in fly.toml.
fly apps create kolbo-orhaner
fly volumes create kolbo_data --region fra --size 1
# Fly warns that one volume means one machine. That's intended for SQLite: answer yes.
```

Turn on backups now, before there's any real data (see [Backups](#backups), Cloudflare R2), then deploy:

```bash
fly deploy --ha=false               # --ha=false: exactly one machine (SQLite)
```

Create the first manager. This also loads the sample catalog, which the manager then edits:

```bash
fly ssh console -C "create-admin manager@example.com 'temporary-pass' 'מנהל הכלבו'"
```

If `fly ssh` says no machine is running, open the site in a browser (it starts the machine) and try again.
Ask the manager to change the password after the first login (הפרטים שלי ← החלפת סיסמה).

Do **not** run `seed-demo` on the live server.

### Day to day

| Task | Command |
|---|---|
| Deploy a new version (after merging to main) | `fly deploy --ha=false` |
| Logs | `fly logs` |
| Status and machine | `fly status` |
| Shell on the server | `fly ssh console` |
| Reset a locked-out manager | `fly ssh console -C "create-admin <email> '<new-pass>'"` |
| Restore the database from backup | `fly ssh console -C "kolbo-restore [time]"`, then `fly apps restart kolbo-orhaner` (see [Restoring](#restoring)) |
| List disk snapshots | `fly volumes snapshots list <volume-id>` (id from `fly volumes list`) |

Deploys replace the code only. The database stays on the volume, and schema migrations run automatically on start.
The site is unavailable for a few seconds during a deploy.

### Your own domain (optional)

```bash
fly certs add orders.example.org
```

Then add the DNS records it prints at your domain registrar. Fly issues the HTTPS certificate.

## Option B: Docker on your own server

```bash
cp .env.example .env            # set NODE_ENV=production, TRUST_PROXY=1 if behind a proxy
docker compose up -d --build
docker compose exec app create-admin manager@example.com 'strong-pass' "מנהל הכלבו"
```

- The database is on the `kolbo-data` volume, at `/data/kolbo.db` inside the container.
- The container has a health check at `GET /healthz`.
- To upgrade: `git pull && docker compose up -d --build`. Schema migrations run automatically on start.
- Backups: set the `LITESTREAM_*` variables in `.env` (see [Backups](#backups)).

HTTPS in front with [Caddy](https://caddyserver.com) (automatic certificates):

```
kolbo.example.org {
    reverse_proxy localhost:3000
}
```

…and set `TRUST_PROXY=1` in `.env`.

Other platforms with persistent volumes (Railway, Render paid plans…) work the same way: deploy from the
Dockerfile, mount a volume at `/data`, set `NODE_ENV=production` and `TRUST_PROXY=1`, and use `/healthz` as the
health check. Without a persistent volume, every deploy starts with an empty database.

## Option C: plain Node on a server

```bash
npm ci --omit=dev
NODE_ENV=production TRUST_PROXY=1 DB_PATH=/var/lib/kolbo/kolbo.db npm start
```

Keep it running with systemd or pm2, and put nginx or Caddy in front for HTTPS. Back up with the
`sqlite3 .backup` command below, or run [Litestream](https://litestream.io) next to it.

## Backups

There are two layers on Fly.io:

1. **Fly volume snapshots.** Automatic and daily, kept for 7 days (`snapshot_retention` in fly.toml).
   They protect against a lost or broken disk, but you can lose up to a day of orders.
2. **Litestream (recommended).** Built into the Docker image. It copies every database change to S3-compatible
   storage within about a second. On start, if the volume is empty, it **restores the latest copy automatically**.
   Point-in-time restore covers the last 30 days. It's off until `LITESTREAM_BUCKET` is set.

### Litestream with Cloudflare R2 (free tier: 10 GB)

1. In the Cloudflare dashboard, open **R2**, enable it, and create a bucket, e.g. `kolbo-backup`.
2. **R2 → Manage API tokens → Create API token**: permission *Object Read & Write*, limited to that bucket.
   Copy the *Access Key ID*, the *Secret Access Key*, and the S3 endpoint
   (`https://<account-id>.r2.cloudflarestorage.com`).
3. Give them to the app as secrets:

   ```bash
   fly secrets set \
     LITESTREAM_BUCKET=kolbo-backup \
     LITESTREAM_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com \
     LITESTREAM_ACCESS_KEY_ID=<access-key-id> \
     LITESTREAM_SECRET_ACCESS_KEY=<secret-access-key>
   ```

   (With Docker Compose, put the same variables in `.env`.)
4. Deploy. `fly logs` should show `replicating to … type=s3` and `snapshot written`.

Backblaze B2 or AWS S3 work the same way with their own endpoint. `LITESTREAM_PATH` (default `kolbo`) is
the folder inside the bucket.

### Restoring

- **Disk lost or replaced:** create a new empty volume with the same name and deploy. Litestream restores the
  latest copy before the app starts.
- **Go back to an earlier moment** (for example, after a mistaken bulk price change). Times are UTC
  (Israel is UTC+2 in winter, UTC+3 in summer):

  ```bash
  fly ssh console -C "kolbo-restore 2027-01-05T16:00:00Z"   # or with no time: the latest copy
  fly apps restart kolbo-orhaner                            # the restored copy goes live on start
  ```

  `kolbo-restore` only downloads the copy (to `/data/kolbo.db.restore`); nothing changes until the restart.
  On start, the current files are moved to `/data/before-restore-<time>/`, so the restore itself can be undone.
  Anything entered after the chosen moment is not in the restored copy.
  With Docker Compose: `docker compose exec app kolbo-restore <time>`, then `docker compose restart`.
- **Without Litestream:** restore a Fly volume snapshot with `fly volumes create kolbo_data --snapshot-id <id>`.

### A one-off copy

Make a consistent copy of the live database at any time:

```bash
sqlite3 /data/kolbo.db ".backup '/backups/kolbo-$(date +%F).db'"
# or, inside the container (no sqlite3 CLI there):
node -e "new (require('node:sqlite').DatabaseSync)('/data/kolbo.db').exec(\"VACUUM INTO '/data/backup.db'\")"
```

## Checklist before going live

- [ ] HTTPS works, `NODE_ENV=production`, `TRUST_PROXY=1` (already set in fly.toml)
- [ ] Litestream backups on, and `snapshot written` seen in the logs
- [ ] First manager created and their password changed; demo data **not** loaded
- [ ] Settings filled in: store name, pickup days and hours, order cutoff, WhatsApp number, address
- [ ] Products checked: real names, units, prices; sample products deleted or hidden
- [ ] Budget numbers imported: the manager uploads the accounting Excel file in מספרי תקציב ← ייבוא.
      The file is read in the browser; only numbers and names are sent. Never commit that file: it has residents' details.
- [ ] Link shared with residents
