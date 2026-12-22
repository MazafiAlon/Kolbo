/* ===== הגדרות וקבועים ===== */
/* תמונת הרקע של דף הבית (src/frontend/img). ריק = ארגז פירות מצויר במקום תמונה */
export const HERO_IMG = '/img/hero.jpg';

export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const money = n => '₪' + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
export const DAYS = ['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
export const STATUS = {new:['התקבלה','s-new'], prep:['בהכנה','s-prep'], ready:['מוכנה לאיסוף','s-ready'], done:['נאספה','s-done'], cancelled:['בוטלה','s-cancel']};
export const FLOW = ['new','prep','ready','done'];
export const NEXT = {new:['prep','התחלת הכנה'], prep:['ready','מוכנה לאיסוף'], ready:['done','נאספה']};
export const BASE_CATS = ['ירקות','פירות','עלים ותבלינים'];
export const DEFAULT_SETTINGS = {storeName:'כלבו אור הנר', pickupDays:[2,5], pickupHours:'16:00–19:00', cutoffHour:20, phone:'', address:'', about:''};
