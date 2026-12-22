// Pickup-day and order-cutoff rules, shared by the server (src/backend) and the browser (served at /shared/pickup.js).
// Dates use the local time zone: the server runs with TZ=Asia/Jerusalem (see src/backend/config.js).
// Keep this file free of Node or browser APIs.

export const pad = n => String(n).padStart(2, '0');

/** Date -> 'YYYY-MM-DD' */
export const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 'YYYY-MM-DD' -> local midnight Date */
export const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

export const isDateKey = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);

/** Ordering for a pickup day closes the day before, at settings.cutoffHour. */
export function cutoffOf(key, settings) {
  const d = parseKey(key);
  d.setDate(d.getDate() - 1);
  d.setHours(+settings.cutoffHour, 0, 0, 0);
  return d;
}

/** Pickup dates in the next 28 days that are still open for ordering. */
export function openPickupDates(settings, now = new Date(), limit = Infinity) {
  const out = [];
  const t = new Date(now); t.setHours(0, 0, 0, 0);
  for (let i = 0; i < 28 && out.length < limit; i++) {
    const x = new Date(t); x.setDate(t.getDate() + i);
    const k = dkey(x);
    if (settings.pickupDays.includes(x.getDay()) && now < cutoffOf(k, settings)) out.push(k);
  }
  return out;
}
