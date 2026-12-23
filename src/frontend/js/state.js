import { BASE_CATS, DEFAULT_SETTINGS } from './config.js';
import { eff } from './views/ui.js';
import { budgetsFromText } from '/shared/budgets.js';
import { activePicks } from '/shared/picks.js';
import { dkey } from '/shared/pickup.js';

/* ===== מצב האפליקציה ===== */
export const S = {ready:false, user:null, profile:null, admin:false, mode:'admin', products:[], orders:[], settings:DEFAULT_SETTINGS,
  picks:[], users:[], adminIds:[], uq:'', budgets:[], bq:'', pending:null, afterAuth:null, cart:{}, authMode:'in', shopTab:'cat', adminTab:'orders', cat:'all', q:'', aDate:null, aStatus:'all', aq:'', sheet:null, edit:null, confirm:null, rFrom:null, rTo:null, rOnlyDone:false, rOpen:null};
try { S.cart = JSON.parse(localStorage.getItem('tz_cart') || '{}'); } catch {}
export const saveCart = () => { try { localStorage.setItem('tz_cart', JSON.stringify(S.cart)); } catch {} };

export function toast(msg, bad){ const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2600); }
export const ERR = {'auth/invalid-credential':'אימייל או סיסמה שגויים','auth/wrong-password':'אימייל או סיסמה שגויים','auth/user-not-found':'אימייל או סיסמה שגויים',
  'auth/email-already-in-use':'כבר קיים חשבון עם האימייל הזה','auth/weak-password':'הסיסמה צריכה לכלול לפחות 6 תווים','auth/invalid-email':'כתובת האימייל לא תקינה',
  'budget/not-found':'מספר התקציב לא נמצא ברשימה או שאינו פעיל. אפשר לברר מול הנהלת החשבונות',
  'permission-denied':'אין הרשאה לפעולה הזו','auth/required':'צריך להתחבר מחדש','auth/too-many-requests':'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות',
  'order/closed-date':'ההזמנות למועד הזה כבר נסגרו. בחרו מועד אחר','order/empty':'הסל ריק','order/unavailable':'אחד המוצרים בסל כבר לא זמין. רעננו את הדף',
  'order/cannot-cancel':'אי אפשר לבטל: ההזמנה כבר בטיפול או שעבר מועד הסגירה','admin/self':'אי אפשר להסיר את עצמך מהניהול','auth/wrong-current':'הסיסמה הנוכחית שגויה',
  'not-found':'הפריט לא נמצא. אולי נמחק','server-error':'תקלה בשרת. נסו שוב'};
export const errMsg = e => ERR[e?.code] || e?.message || 'משהו השתבש';

/** Recommendation groups shown in the shop today, each with its visible products (empty groups left out). */
export const shownPicks = () => activePicks(S.picks, dkey(new Date()))
  .map(g => ({...g, items:g.products.map(prodById).filter(p => p && p.active !== false)})).filter(g => g.items.length);
export const isPicked = p => shownPicks().some(g => g.products.includes(p.id));
export const cats = () => [...new Set([...BASE_CATS, ...S.products.map(p => p.cat).filter(Boolean)])];
export const prodById = id => S.products.find(p => p.id === id);
export const cartLines = () => Object.entries(S.cart).map(([id, q]) => ({p:prodById(id), q})).filter(l => l.p && l.p.active !== false && l.q > 0);
export const cartEst = () => cartLines().reduce((s, l) => s + l.q * eff(l.p), 0);
export const isMgrView = () => S.admin && S.mode === 'admin';
export const budgetOk = n => S.budgets.some(b => b.num === String(n) && b.active !== false);
export function parseBudgets(text){
  const {list, skipped} = budgetsFromText(text);
  return {ok:list, skipped};
}
