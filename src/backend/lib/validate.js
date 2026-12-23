import { badRequest } from './http-error.js';
import { isDateKey } from '../../shared/pickup.js';

export { BUDGET_RE } from '../../shared/budgets.js';
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ICON_RE = /^[a-z]{0,20}$/;
const COLOR_RE = /^(#[0-9a-fA-F]{6})?$/;
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PHOTO = 400_000; // the browser shrinks photos to 420px JPEG, about 30-60 KB

export const round2 = n => Math.round(n * 100) / 100;

/** Trimmed string with a max length. `null`/`undefined` become ''. */
export function str(v, max, field, { required = false } = {}) {
  if (v == null) v = '';
  if (typeof v !== 'string') throw badRequest('validation', `${field}: must be text`);
  v = v.trim();
  if (required && !v) throw badRequest('validation', `${field}: required`);
  if (v.length > max) throw badRequest('validation', `${field}: too long`);
  return v;
}

/** Finite number in [min, max], rounded to 2 decimals. Numeric strings are accepted. */
export function num(v, field, { min = 0, max = 100_000 } = {}) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw badRequest('validation', `${field}: invalid number`);
  return round2(n);
}

export const password = v => (typeof v === 'string' ? v : '');

export function product(b) {
  const p = {
    name: str(b.name, 80, 'name', { required: true }),
    cat: str(b.cat, 40, 'cat', { required: true }),
    unit: b.unit === 'unit' || b.unit === 'kg' ? b.unit : null,
    price: num(b.price, 'price'),
    note: str(b.note, 30, 'note'),
    color: str(b.color, 7, 'color'),
    icon: str(b.icon, 20, 'icon'),
    photo: typeof b.photo === 'string' ? b.photo : '',
    sale: b.sale === '' || b.sale == null ? '' : num(b.sale, 'sale'),
    promo: str(b.promo, 30, 'promo'),
    active: b.active !== false
  };
  if (!p.unit) throw badRequest('validation', 'unit: must be kg or unit');
  if (!COLOR_RE.test(p.color)) throw badRequest('validation', 'color: invalid');
  if (!ICON_RE.test(p.icon)) throw badRequest('validation', 'icon: invalid');
  if (p.photo && (!PHOTO_RE.test(p.photo) || p.photo.length > MAX_PHOTO)) throw badRequest('validation', 'photo: invalid or too large');
  return p;
}

/** A recommendation group. `productExists(id)` checks each product id. */
export function pick(b, productExists) {
  const ids = Array.isArray(b.products) ? [...new Set(b.products.map(String))] : null;
  if (!ids || ids.length > 200) throw badRequest('validation', 'products: must be a list');
  if (!ids.every(productExists)) throw badRequest('validation', 'products: unknown product');
  const date = (v, field) => {
    if (v === '' || v == null) return '';
    if (!isDateKey(v) || Number.isNaN(Date.parse(v))) throw badRequest('validation', `${field}: invalid date`);
    return v;
  };
  const g = {
    title: str(b.title, 40, 'title', { required: true }),
    products: ids,
    starts: date(b.starts, 'starts'),
    ends: date(b.ends, 'ends'),
    sort: Number.isInteger(b.sort) ? b.sort : 0
  };
  if (g.starts && g.ends && g.starts > g.ends) throw badRequest('validation', 'ends: before starts');
  return g;
}

export function settings(b) {
  const days = Array.isArray(b.pickupDays) ? [...new Set(b.pickupDays)] : [];
  if (!days.length || !days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) throw badRequest('validation', 'pickupDays: invalid');
  const cutoffHour = Number(b.cutoffHour);
  if (!Number.isInteger(cutoffHour) || cutoffHour < 0 || cutoffHour > 23) throw badRequest('validation', 'cutoffHour: invalid');
  return {
    storeName: str(b.storeName, 60, 'storeName') || 'הכלבו',
    pickupDays: days.sort(),
    pickupHours: str(b.pickupHours, 40, 'pickupHours'),
    cutoffHour,
    phone: str(b.phone, 30, 'phone'),
    address: str(b.address, 120, 'address'),
    about: str(b.about, 500, 'about')
  };
}
