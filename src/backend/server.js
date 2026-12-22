import { config } from './config.js'; // first: sets TZ
import { openDb } from './db/index.js';
import { createApp } from './app.js';

const db = openDb(config.dbPath);
const app = createApp({ db, config });

db.purgeSessions(Date.now());
const sweep = setInterval(() => db.purgeSessions(Date.now()), 6 * 3600e3);
sweep.unref();

const server = app.listen(config.port, config.host, () => {
  console.log(`Kolbo listening on http://localhost:${config.port}  db=${config.dbPath}  TZ=${process.env.TZ}  env=${process.env.NODE_ENV || 'development'}`);
  if (!db.adminIds().length) console.log('No admin yet. Create one with: npm run create-admin -- <email> <password> "<name>"');
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  clearInterval(sweep);
  server.close(() => { db.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref(); // don't hang on keep-alive connections
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
