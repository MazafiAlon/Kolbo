import { esc } from '../config.js';
import { ICONS, ICON_BY_NAME } from '../icons.js';
import { S } from '../state.js';

/* ===== תצוגות ===== */
export { isSale, effectivePrice as eff } from '/shared/pricing.js';
export const unitLbl = p => p.unit === 'kg' ? 'לק״ג' : 'ל' + esc(p.note || 'יחידה');
export const sortP = ps => [...ps].sort((a, b) => a.cat.localeCompare(b.cat, 'he') || a.name.localeCompare(b.name, 'he'));
export const sv = (body, vb = '0 0 24 24') => `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const UI = {
  search: sv('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  cart: sv('<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/>'),
  user: sv('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  box: sv('<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>'),
  gear: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
  cal: sv('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  clock: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  leaf: sv('<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19l8-8"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  chat: sv('<path d="M4 20l1.5-4A8 8 0 1 1 9 19.5z"/>'),
  pin: sv('<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>')
};
export const ART = {
  all:'<path d="M8 28h48l-6 26a4 4 0 0 1-4 3H18a4 4 0 0 1-4-3z" fill="#d9a066"/><path d="M14 28c2-12 10-18 18-18s16 6 18 18" stroke="#8a5a2b" stroke-width="4" fill="none"/><circle cx="22" cy="26" r="7" fill="#e0472e"/><circle cx="34" cy="23" r="7" fill="#f39c12"/><circle cx="45" cy="27" r="6" fill="#7cb342"/><path d="M14 38h36M16 46h32" stroke="#b07a44" stroke-width="2.5"/>',
  sale:'<path d="M10 30L30 10h20v20L30 50z" fill="#f24b36"/><circle cx="42" cy="18" r="4" fill="#fff"/><path d="M24 36l10-10" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="25" cy="28" r="2.6" fill="#fff"/><circle cx="33" cy="35" r="2.6" fill="#fff"/>',
  top:'<path d="M32 8l7 15 16 2-12 11 3 16-14-8-14 8 3-16L9 25l16-2z" fill="#ffc531" stroke="#e8a400" stroke-width="2" stroke-linejoin="round"/>'
};
export const art = k => `<svg viewBox="0 0 64 64" aria-hidden="true">${ART[k] || (ICONS[k] ? ICONS[k][1] : '')}</svg>`;
export const catIcon = c => { const p = S.products.find(x => x.cat === c && (x.icon || ICON_BY_NAME[x.name])); return p ? (p.icon || ICON_BY_NAME[p.name]) : 'all'; };
export const CAT_ICON = {'ירקות':'carrot','פירות':'apple','עלים ותבלינים':'parsley'};
export const catTitle = c => c === 'all' ? 'כל המוצרים' : c === 'sale' ? 'מבצעי השבוע' : c === 'top' ? 'המומלצים שלנו' : c;
export const waNum = ph => { const d = String(ph).replace(/\D/g, ''); return d.startsWith('0') ? '972' + d.slice(1) : d; };
