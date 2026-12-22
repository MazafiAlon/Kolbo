import { pad, dkey, parseKey, cutoffOf, openPickupDates } from '/shared/pickup.js';
export { pad, dkey, cutoffOf };
import { DAYS } from './config.js';
import { S } from './state.js';

/* ===== תאריכים (הכללים עצמם משותפים עם השרת: src/shared/pickup.js) ===== */
export const dLabel = k => { const d = parseKey(k); return `יום ${DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth()+1}`; };
export const pickupDates = (st, n = 3) => openPickupDates(st, new Date(), n);
export const cutoffLabel = k => { const c = cutoffOf(k, S.settings); return `יום ${DAYS[c.getDay()]} ב-${pad(c.getHours())}:00`; };
export const fmtQty = (q, unit, note) => unit === 'kg' ? `${q} ק״ג` : `${q} ${note || 'יח׳'}`;
export const shortId = id => String(id).slice(-5).toUpperCase();
