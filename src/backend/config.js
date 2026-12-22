// All runtime configuration comes from environment variables. See .env.example.
// This module must be imported before anything that creates Dates: pickup days and cutoffs are in Israel time.
process.env.TZ ||= 'Asia/Jerusalem';

const env = process.env;
const production = env.NODE_ENV === 'production';
const bool = (v, dflt) => (v == null || v === '' ? dflt : v === 'true' || v === '1');

export const config = {
  production,
  port: Number(env.PORT) || 3000,
  host: env.HOST || '0.0.0.0',
  dbPath: env.DB_PATH || 'data/kolbo.db',
  // Secure cookies need HTTPS. On by default in production. Set COOKIE_SECURE=false to try production over plain HTTP.
  secureCookies: bool(env.COOKIE_SECURE, production),
  // Behind a reverse proxy (nginx, Caddy, Fly, Render...) set TRUST_PROXY=1 so req.ip is the real client IP.
  trustProxy: env.TRUST_PROXY ? (/^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY) : false,
  logRequests: bool(env.LOG_REQUESTS, production)
};
