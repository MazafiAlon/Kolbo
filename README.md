# כלבו אור הנר – Kolbo Or HaNer ordering app

Community produce pre-orders. Customers browse the catalog, fill a cart and send an order for a fixed pickup day.
The kolbo staff prepare the orders, use a combined pick list, and export the orders to Excel.
For billing, the "סיכום לפי תקציב" tab totals each budget number's orders over any period (by pickup date) and exports
a summary or a per-order breakdown.

- **Backend:** Node.js 22 + Express 5, with SQLite through the built-in `node:sqlite` (no native modules)
- **Frontend:** plain HTML/CSS and browser ES modules. No framework and no build step. Served by the backend
- **Deploy:** Fly.io (config included), any Docker host, or plain Node. All data is in one SQLite file,
  with optional continuous backup to S3-compatible storage (Litestream)

## Quick start

```bash
nvm use              # Node 22 (see .nvmrc)
npm install
npm run seed:demo    # optional: demo users, budgets, products and orders (empty database only)
npm run dev          # http://localhost:3000, restarts on changes in src/
```

Demo logins (password `123456`): `manager@demo.co.il` (manager) and `dana@demo.co.il` (customer).

For a real installation, skip `seed:demo` and create the first manager. This also loads the sample catalog:

```bash
npm run create-admin -- manager@example.com 'a-strong-password' "מנהל הכלבו"
```

| Command | What it does |
|---|---|
| `npm start` | Run the server (reads `.env` if present) |
| `npm run dev` | Run with auto-restart |
| `npm test` | Unit and API tests (`node:test`, no extra dependencies) |
| `npm run create-admin -- <email> <password> [name]` | Create a manager, or reset an existing user's password and make them a manager |
| `npm run import-budgets -- <file.xlsx\|csv> [--replace] [--dry-run]` | Load budget numbers and names from the accounting Excel file (managers can also upload it in the app) |
| `npm run seed:demo` | Load demo data into an empty database |

Configuration is by environment variables. See [.env.example](.env.example).
Deployment is covered in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), and the HTTP API in [docs/API.md](docs/API.md).

## Project structure

```
src/
  backend/                 Node.js server
    server.js              entry point: config, DB, HTTP, graceful shutdown
    app.js                 builds the Express app: static files + /api routers
    config.js              environment variables (and TZ=Asia/Jerusalem)
    db/
      index.js             openDb(): every SQL query in the app
      migrations.js        versioned schema (PRAGMA user_version)
      seed-data.js         default settings, sample catalog, demo budgets
    lib/                   http-error, validate, passwords (scrypt), sessions, rate-limit
    middleware/            security headers + same-origin check, session/roles, errors, logger
    routes/                auth, me, catalog (settings + products), budgets, orders, users/admins
  frontend/                static site served at /
    index.html
    favicon.svg
    css/app.css
    js/
      main.js              boot + DOM event wiring
      api.js               REST client (the only file that talks to the server)
      state.js             app state, cart, error messages
      actions.js           button and form handlers
      config.js, dates.js, icons.js
      views/               layout, shop (customers), admin (kolbo staff), ui helpers
  shared/                  used by BOTH sides (served to the browser at /shared)
    pickup.js              pickup days and order cutoff
    pricing.js             sale / effective price
    report.js              billing summary per budget number for a period
    picks.js               which recommendation groups are shown on a given day
    budgets.js, xlsx.js    budget list import (accounting Excel / CSV)
scripts/                   create-admin, seed-demo
deploy/                    container entrypoint, create-admin and kolbo-restore commands, Litestream config
test/                      backend/ (API, DB) and shared/ (business rules)
docs/                      DEPLOYMENT.md, API.md
Dockerfile, docker-compose.yml, fly.toml, .github/workflows/ci.yml
```

## Roles and rules (enforced by the server)

- **Guests** can browse the catalog and fill a cart. Sending an order requires an account.
- **Customers** sign up with a budget number that must be active in the budgets table. They see only their own profile and
  orders. They can cancel only an order that is still "new", and only before the cutoff.
- **Managers** are users in the `admins` table. They see all orders and users, and manage statuses, products, prices,
  recommendation groups ("המומלצים", each shown only between its dates), budget numbers, settings and other managers. Nobody can remove their own manager role.
- **Orders:** the pickup date must be an open pickup day before its cutoff. Quantities go in 0.5 kg steps or whole units.
  **Product names and prices are always taken from the catalog on the server**, never from the browser.
- **Security:** scrypt password hashes, random session tokens (stored hashed) in an httpOnly SameSite cookie, rate-limited login,
  cross-site writes rejected, and a strict Content-Security-Policy.

## Passwords

There's no email service, so a forgotten password goes through the staff. In **משתמשים והרשאות** a manager clicks **איפוס**
to create a one-time temporary password. That signs the user out everywhere. The user signs in with it and changes it under
**הפרטים שלי ← החלפת סיסמה**. If the only manager is locked out, run `create-admin` again with their email on the server.

## Customising

- Home-page picture: replace `src/frontend/img/hero.jpg` (a landscape image, about 1200px or wider). Set `HERO_IMG = ''` in
  `src/frontend/js/config.js` to show the illustrated fruit crate instead.
- Colours: the CSS variables at the top of `src/frontend/css/app.css`. The app always uses the bright theme.
- Store name, pickup days and hours, cutoff hour, WhatsApp number and address: in the app, under **הגדרות**.
