import express from 'express';
import { fileURLToPath } from 'node:url';
import { attemptLimiter } from './lib/rate-limit.js';
import { securityHeaders, sameOriginWrites, noStore } from './middleware/security.js';
import { loadUser } from './middleware/session.js';
import { requestLogger } from './middleware/logger.js';
import { apiNotFound, apiErrors } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import { settingsRoutes, productRoutes, pickRoutes } from './routes/catalog.js';
import budgetRoutes from './routes/budgets.js';
import orderRoutes from './routes/orders.js';
import { userRoutes, adminRoutes } from './routes/users.js';

const FRONTEND_DIR = fileURLToPath(new URL('../frontend', import.meta.url));
const SHARED_DIR = fileURLToPath(new URL('../shared', import.meta.url));

/**
 * Builds the Express app: static frontend + JSON API under /api.
 * @param {{ db: ReturnType<import('./db/index.js').openDb>, config: Partial<typeof import('./config.js').config> }} deps
 */
export function createApp({ db, config = {} }) {
  const cfg = { secureCookies: false, trustProxy: false, logRequests: false, ...config };
  const limiters = {
    login: attemptLimiter({ max: 10 }),  // per IP + account, also used for password changes
    signup: attemptLimiter({ max: 30 })  // per IP. A family or the kolbo's computer may share one
  };
  const deps = { db, config: cfg, limiters };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', cfg.trustProxy);
  app.use(securityHeaders({ hsts: cfg.secureCookies }));

  // Liveness/readiness probe for Docker and hosting platforms.
  app.get('/healthz', (_req, res) => {
    db.raw.prepare('SELECT 1').get();
    res.set('Cache-Control', 'no-store').json({ ok: true });
  });

  app.use('/shared', express.static(SHARED_DIR));
  app.use(express.static(FRONTEND_DIR));

  const api = express.Router();
  if (cfg.logRequests) api.use(requestLogger);
  api.use(noStore, sameOriginWrites, express.json({ limit: '1mb' }), loadUser(db));
  api.use('/auth', authRoutes(deps));
  api.use('/me', meRoutes(deps));
  api.use('/settings', settingsRoutes(deps));
  api.use('/products', productRoutes(deps));
  api.use('/picks', pickRoutes(deps));
  api.use('/budgets', budgetRoutes(deps));
  api.use('/orders', orderRoutes(deps));
  api.use('/users', userRoutes(deps));
  api.use('/admins', adminRoutes(deps));
  api.use(apiNotFound, apiErrors);
  app.use('/api', api);

  return app;
}
