// Creates the first admin (or promotes an existing user, and optionally resets their password).
// Usage: npm run create-admin -- <email> <password> ["Full name"]
import { config } from '../src/backend/config.js';
import { openDb } from '../src/backend/db/index.js';
import { hashPassword } from '../src/backend/lib/passwords.js';

const [email, password, name = 'מנהל הכלבו'] = process.argv.slice(2);
if (!email || !password || password.length < 6) {
  console.error('Usage: npm run create-admin -- <email> <password (6+ chars)> ["Full name"]');
  process.exit(1);
}

const db = openDb(config.dbPath);
const existing = db.userByEmail(email);
const passHash = await hashPassword(password);
let uid;
if (existing) {
  uid = existing.uid;
  db.setPassword(uid, passHash);
  console.log(`User ${email} exists: password updated.`);
} else {
  uid = db.createUser({ email, passHash, name });
  console.log(`Created user ${email}.`);
}
db.setAdmin(uid, true);
if (!db.products().length) { db.seedProducts(); console.log('Loaded the sample product catalog.'); }
console.log(`${email} is now an admin.`);
db.close();
