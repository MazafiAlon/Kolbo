# HTTP API

JSON over HTTP, under `/api`. Authentication uses the `kolbo_sid` httpOnly cookie that login and sign-up set.
Errors look like `{ "error": { "code": "budget/not-found", "message": "..." } }`. The browser translates `code` to Hebrew
(`src/frontend/js/state.js`, `ERR`).

Access: **public** = anyone · **user** = signed in · **admin** = signed-in manager.

## Session

| Method | Path | Access | Body / notes |
|---|---|---|---|
| POST | `/api/auth/signup` | public | `{email, password, name, budget, phone?}`. Budget must be active. Rate-limited |
| POST | `/api/auth/login` | public | `{email, password}`. Rate-limited |
| POST | `/api/auth/logout` | public | |
| GET | `/api/me` | public | `{user:null}` or `{user, profile, admin}` |
| PUT | `/api/me/profile` | user | `{name, budget, phone}` |
| PUT | `/api/me/password` | user | `{current, password}`. Signs out other devices |

## Catalog and settings

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/settings` | public | store name, pickup days/hours, cutoff hour, contact |
| PUT | `/api/settings` | admin | full settings object |
| GET | `/api/products` | public | active products only. Admins get all |
| POST | `/api/products` | admin | `{name, cat, unit:'kg'\|'unit', price, note?, color?, icon?, photo?, sale?, promo?, active?}` |
| PUT | `/api/products/:id` | admin | same body |
| DELETE | `/api/products/:id` | admin | also removes the product from recommendation groups |
| POST | `/api/products/seed` | admin | load / restore the 22 sample products (and the sample recommendation group, if there are none) |
| GET | `/api/picks` | public | recommendation groups ("המומלצים") shown today. Admins get all of them, including planned and ended ones |
| POST | `/api/picks` | admin | `{title, products:[productId…], starts?:'YYYY-MM-DD', ends?:'YYYY-MM-DD', sort?}`. Both dates inclusive, Israel time; empty means open-ended |
| PUT | `/api/picks/:id` | admin | same body |
| DELETE | `/api/picks/:id` | admin | |

## Orders

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/orders/mine` | user | own orders, newest first |
| GET | `/api/orders` | admin | all orders |
| POST | `/api/orders` | user | `{budget, pickup:'YYYY-MM-DD', note?, items:[{pid, qty}]}`. The server sets names and prices |
| PATCH | `/api/orders/:id` | user/admin | `{status}`. Admin: any of `new prep ready done cancelled`. Customer: only own `new` → `cancelled` before the cutoff |

## Budgets

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/budgets/:num/check` | user | `{ok}`. One number at a time |
| GET | `/api/budgets` | admin | the full table |
| PUT | `/api/budgets/:num` | admin | `{label?, active}` |
| DELETE | `/api/budgets/:num` | admin | |
| POST | `/api/budgets/import` | admin | `{list:[{num, label}], replace?}`. With `replace`, numbers not in the list are disabled |

## Users and managers

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/users` | admin | |
| POST | `/api/users/:uid/reset-password` | admin | returns `{password}` (one-time, temporary) |
| GET | `/api/admins` | admin | list of manager uids |
| PUT | `/api/admins/:uid` | admin | make a user a manager |
| DELETE | `/api/admins/:uid` | admin | remove the role (not yourself) |

## Other

`GET /healthz` returns `{ok:true}` when the server and database respond.
