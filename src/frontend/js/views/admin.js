import { DAYS, FLOW, NEXT, STATUS, esc, money } from '../config.js';
import { ICONS, ICON_BY_NAME, pic } from '../icons.js';
import { dLabel, dkey, fmtQty, pad, pickupDates, shortId } from '../dates.js';
import { S, budgetOk, cats, prodById } from '../state.js';
import { isSale } from './ui.js';
import { tabBtn, topBar } from './layout.js';
import { badge, itemsList } from './shop.js';

/* --- צד הכלבו --- */
export function adminView(){
  const t = S.adminTab;
  const body = t === 'orders' ? ordersAdmin() : t === 'pick' ? pickAdmin() : t === 'products' ? productsAdmin() : t === 'budgets' ? budgetsAdmin() : t === 'users' ? usersAdmin() : settingsAdmin();
  return `${topBar()}<nav class="tabs">${tabBtn('adminTab','orders','הזמנות')}${tabBtn('adminTab','pick','רשימת ליקוט')}${tabBtn('adminTab','products','מוצרים')}${tabBtn('adminTab','budgets','מספרי תקציב')}${tabBtn('adminTab','users','משתמשים והרשאות')}${tabBtn('adminTab','settings','הגדרות')}</nav>
  <main class="wrap">${body}</main>${S.sheet === 'prod' ? prodSheet() : ''}${S.sheet === 'export' ? exportSheet() : ''}`;
}
export function adminDates(){
  const ks = new Set([...pickupDates(S.settings, 3), ...S.orders.map(o => o.pickup)]);
  return [...ks].sort().reverse();
}
export function ensureDate(){
  if (S.aDate) return;
  const today = dkey(new Date());
  const withOrders = [...new Set(S.orders.filter(o => o.pickup >= today && o.status !== 'cancelled').map(o => o.pickup))].sort();
  S.aDate = withOrders[0] || pickupDates(S.settings, 1)[0] || adminDates()[0] || today;
}
export const dateSelect = () => `<label>יום איסוף<select id="a-date">${adminDates().map(k => `<option value="${k}" ${k === S.aDate ? 'selected' : ''}>${dLabel(k)} (${S.orders.filter(o => o.pickup === k && o.status !== 'cancelled').length})</option>`).join('')}</select></label>`;
export const ordersFor = k => S.orders.filter(o => o.pickup === k);
export function ordersAdmin(){
  ensureDate();
  const os = ordersFor(S.aDate), live = os.filter(o => o.status !== 'cancelled');
  const cnt = s => os.filter(o => o.status === s).length;
  return `<div class="toolbar">${dateSelect()}<input id="a-q" type="search" placeholder="חיפוש לפי שם או מספר תקציב" value="${esc(S.aq)}" aria-label="חיפוש הזמנה">
    <button class="btn" data-act="export">ייצוא לאקסל</button><button class="btn" data-act="refresh">רענון</button></div>
  <div class="stats"><div class="stat hl"><b>${cnt('new')}</b><span>חדשות שממתינות</span></div><div class="stat"><b>${cnt('prep')}</b><span>בהכנה</span></div>
    <div class="stat"><b>${cnt('ready')}</b><span>מוכנות לאיסוף</span></div><div class="stat"><b>${money(live.reduce((s, o) => s + o.est, 0))}</b><span>סכום משוער ליום</span></div></div>
  <div class="chips">${['all', 'new', 'prep', 'ready', 'done', 'cancelled'].map(s => `<button class="chip ${S.aStatus === s ? 'on' : ''}" data-act="aStatus" data-v="${s}">${s === 'all' ? 'הכל' : STATUS[s][0]} <small>${s === 'all' ? os.length : cnt(s)}</small></button>`).join('')}</div>
  <div class="olist" id="olist">${orderCards()}</div>`;
}
export function orderCards(){
  const q = S.aq.trim();
  const os = ordersFor(S.aDate).filter(o => (S.aStatus === 'all' || o.status === S.aStatus) && (!q || o.name.includes(q) || String(o.budget).includes(q)))
    .sort((a, b) => FLOW.concat('cancelled').indexOf(a.status) - FLOW.concat('cancelled').indexOf(b.status) || a.createdAt - b.createdAt);
  if (!os.length) return '<p class="empty">אין הזמנות שמתאימות לסינון</p>';
  return os.map(o => {
    const nx = NEXT[o.status];
    const created = new Date(o.createdAt);
    return `<article class="oc st-${o.status}"><header><div><h3>${esc(o.name)}</h3>
      <p class="mut">תקציב <b dir="ltr">${esc(o.budget)}</b>${budgetOk(o.budget) ? '' : ' <span class="warnb">לא פעיל בטבלת התקציבים</span>'}${o.phone ? ` · <span dir="ltr">${esc(o.phone)}</span>` : ''} · #${shortId(o.id)} · הוזמן ${created.getDate()}.${created.getMonth() + 1} ${pad(created.getHours())}:${pad(created.getMinutes())}</p></div>${badge(o.status)}</header>
      ${itemsList(o)}${o.note ? `<p class="note">${esc(o.note)}</p>` : ''}
      <footer><span>כ-${money(o.est)}</span><div class="row">
        ${nx ? `<button class="btn pri" data-act="setStatus" data-id="${esc(o.id)}" data-v="${nx[0]}">${nx[1]}</button>` : ''}
        ${o.status === 'cancelled' ? `<button class="btn" data-act="setStatus" data-id="${esc(o.id)}" data-v="new">שחזור</button>` : ''}
        ${['new', 'prep', 'ready'].includes(o.status) ? (S.confirm === o.id ? `<button class="btn acc" data-act="setStatus" data-id="${esc(o.id)}" data-v="cancelled">לאשר ביטול</button>` : `<button class="btn" data-act="askCancel" data-id="${esc(o.id)}">ביטול</button>`) : ''}
      </div></footer></article>`;
  }).join('');
}
export function pickData(){
  const m = {};
  ordersFor(S.aDate).filter(o => o.status !== 'cancelled').forEach(o => o.items.forEach(i => {
    const k = i.pid || i.name; m[k] ??= {name:i.name, unit:i.unit, note:i.note, cat:prodById(i.pid)?.cat || 'אחר', qty:0, n:0};
    m[k].qty = Math.round((m[k].qty + i.qty) * 100) / 100; m[k].n++;
  }));
  return Object.values(m).sort((a, b) => a.cat.localeCompare(b.cat, 'he') || a.name.localeCompare(b.name, 'he'));
}
export function pickAdmin(){
  ensureDate();
  const rows = pickData(), groups = [...new Set(rows.map(r => r.cat))];
  return `<div class="toolbar">${dateSelect()}<button class="btn" data-act="copyPick">העתקת הרשימה</button></div>
  <p class="mut">כמויות מרוכזות מכל ההזמנות ליום שנבחר, בלי הזמנות מבוטלות. זו הרשימה לקנייה מהספק ולליקוט.</p>
  ${rows.length ? groups.map(g => `<h2 class="sec">${esc(g)}</h2><table><thead><tr><th>מוצר</th><th>כמות כוללת</th><th>הזמנות</th></tr></thead><tbody>
    ${rows.filter(r => r.cat === g).map(r => `<tr><td>${esc(r.name)}</td><td class="n">${fmtQty(r.qty, r.unit, r.note)}</td><td>${r.n}</td></tr>`).join('')}</tbody></table>`).join('') : '<p class="empty">אין הזמנות ליום הזה</p>'}`;
}
export function productsAdmin(){
  const groups = cats().filter(c => S.products.some(p => p.cat === c));
  return `<div class="toolbar"><button class="btn pri" data-act="editProd">מוצר חדש</button>
    ${S.products.length ? '' : '<button class="btn" data-act="seedProducts">טעינת מוצרים לדוגמה</button>'}</div>
  <p class="mut">אפשר לשנות מחיר ישירות ברשימה: מקלידים מחיר חדש, והוא נשמר כשיוצאים מהשדה. מוצר כבוי לא מוצג ללקוחות, אבל נשמר לשימוש בהמשך.</p>
  ${groups.map(g => `<h2 class="sec">${esc(g)}</h2><div class="plist">${S.products.filter(p => p.cat === g).sort((a, b) => a.name.localeCompare(b.name, 'he')).map(p => `
    <div class="prow ${p.active === false ? 'off' : ''}">${pic(p, 'pic sm')}
    <div><b>${esc(p.name)}</b>${isSale(p) ? ` <span class="b-sale sm">מבצע ${money(+p.sale)}</span>` : ''}${p.featured ? ' <span class="b-top sm">מומלץ</span>' : ''}<div class="price-in">₪<input type="number" step="0.1" min="0" inputmode="decimal" dir="ltr" value="${esc(p.price)}" data-price="${esc(p.id)}" aria-label="מחיר ${esc(p.name)}"><span class="mut">${p.unit === 'kg' ? 'לק״ג' : 'ל' + esc(p.note || 'יחידה')}</span></div></div>
    <button class="sw-t ${p.active === false ? '' : 'on'}" data-act="toggleProd" data-id="${esc(p.id)}" aria-label="הצגה ללקוחות: ${esc(p.name)}" aria-pressed="${p.active !== false}"></button>
    <button class="btn" data-act="editProd" data-id="${esc(p.id)}">עריכה</button></div>`).join('')}</div>`).join('') || '<p class="empty">אין מוצרים עדיין</p>'}`;
}
export function prodSheet(){
  const p = S.edit;
  const curIcon = p.icon ?? ICON_BY_NAME[p.name] ?? '';
  return `<div class="scrim" data-act="close"></div><section class="sheet" role="dialog" aria-label="עריכת מוצר"><form class="form" id="prodForm">
  <header><h2>${p.id ? 'עריכת מוצר' : 'מוצר חדש'}</h2><button type="button" class="x" data-act="close" aria-label="סגירה">×</button></header>
  <label>שם המוצר<input id="e-name" value="${esc(p.name)}"></label>
  <div class="two"><label>קטגוריה<input id="e-cat" list="catlist" value="${esc(p.cat)}"><datalist id="catlist">${cats().map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
  <label>נמכר לפי<select id="e-unit"><option value="kg" ${p.unit === 'kg' ? 'selected' : ''}>משקל (ק״ג)</option><option value="unit" ${p.unit === 'unit' ? 'selected' : ''}>יחידות</option></select></label></div>
  <div class="two"><label>מחיר (₪)<input id="e-price" type="number" step="0.1" min="0" inputmode="decimal" dir="ltr" value="${esc(p.price)}"></label>
  <label>שם היחידה (למשל צרור, סלסלה)<input id="e-note" value="${esc(p.note || '')}"></label></div>
  <div class="imgrow">${pic({...p, icon:curIcon}, 'pic md')}<div class="form" style="flex:1">
    <label>איור<select id="e-icon"><option value="">ללא איור</option>${Object.entries(ICONS).map(([k, [n]]) => `<option value="${k}" ${k === curIcon ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>צילום משלכם (מחליף את האיור)<input type="file" id="e-photo" accept="image/*"></label>
    ${p.photo ? '<button type="button" class="btn" data-act="rmPhoto">הסרת הצילום</button>' : ''}</div></div>
  <div class="two"><label>מחיר מבצע (ריק = בלי מבצע)<input id="e-sale" type="number" step="0.1" min="0" inputmode="decimal" dir="ltr" value="${esc(p.sale ?? '')}"></label>
  <label>טקסט תגית המבצע<input id="e-promo" placeholder="מבצע השבוע" value="${esc(p.promo || '')}"></label></div>
  <label class="chk"><input type="checkbox" id="e-feat" ${p.featured ? 'checked' : ''}> להציג ב"המומלצים שלנו"</label>
  <label>צבע רקע<input id="e-color" type="color" value="${esc(p.color || '#4f8a3a')}" style="padding:4px"></label>
  <p class="err" id="prodErr"></p>
  <div class="row"><button class="btn pri" style="flex:1">שמירה</button>
  ${p.id ? (S.confirm === 'del' ? `<button type="button" class="btn acc" data-act="delProd">לאשר מחיקה</button>` : `<button type="button" class="btn" data-act="askDel">מחיקה</button>`) : ''}</div>
  </form></section>`;
}
export function budgetsAdmin(){
  const active = S.budgets.filter(b => b.active !== false).length;
  return `<div class="stats"><div class="stat"><b>${active}</b><span>מספרי תקציב פעילים</span></div><div class="stat"><b>${S.budgets.length - active}</b><span>מושבתים</span></div></div>
  <p class="mut">הרשימה מגיעה מהנהלת החשבונות. רק מספר שמופיע כאן כפעיל יתקבל בהרשמה ובהזמנה. השבתה חוסמת הזמנות חדשות ושומרת את ההיסטוריה.</p>
  <details class="card" ${S.budgets.length ? '' : 'open'}><summary><b>ייבוא מאקסל של הנהלת החשבונות</b></summary>
    <div class="form" style="margin-top:12px">
    <p class="mut">מעתיקים מהאקסל שתי עמודות, מספר תקציב ושם (השם לא חובה), ומדביקים כאן. אפשר גם לבחור קובץ CSV. שורת כותרת תדולג אוטומטית.</p>
    <textarea id="b-paste" rows="6" dir="auto" placeholder="1042&#9;משפחת לוי&#10;1187&#9;משפחת כהן"></textarea>
    <label>או קובץ CSV<input type="file" id="b-file" accept=".csv,.txt,text/csv"></label>
    <label class="chk"><input type="checkbox" id="b-replace"> החלפת כל הרשימה: מספרים שלא בקובץ יושבתו</label>
    <button class="btn pri" data-act="importBudgets">ייבוא</button></div></details>
  <form class="card form" id="budForm"><b>הוספה ידנית</b>
    <div class="two"><label>מספר תקציב<input id="nb-num" dir="ltr" inputmode="numeric"></label><label>שם (לא חובה)<input id="nb-label"></label></div>
    <button class="btn">הוספה</button></form>
  <input id="b-q" type="search" placeholder="חיפוש לפי מספר או שם" value="${esc(S.bq)}" aria-label="חיפוש מספר תקציב">
  <table><thead><tr><th>מספר</th><th>שם</th><th>פעיל</th><th></th></tr></thead><tbody id="blist">${budgetRows()}</tbody></table>`;
}
export function budgetRows(){
  const q = S.bq.trim();
  const list = S.budgets.filter(b => !q || b.num.includes(q) || (b.label || '').includes(q))
    .sort((a, b) => a.num.localeCompare(b.num, 'he', {numeric:true}));
  if (!list.length) return '<tr><td colspan="4" class="empty">אין מספרי תקציב</td></tr>';
  return list.map(b => `<tr class="${b.active === false ? 'off' : ''}"><td class="n" dir="ltr">${esc(b.num)}</td><td>${esc(b.label || '')}</td>
    <td><button class="sw-t ${b.active === false ? '' : 'on'}" data-act="toggleBudget" data-id="${esc(b.num)}" aria-label="פעיל: ${esc(b.num)}" aria-pressed="${b.active !== false}"></button></td>
    <td>${S.confirm === 'b:' + b.num ? `<button class="btn acc" data-act="delBudget" data-id="${esc(b.num)}">לאשר</button>` : `<button class="btn" data-act="askDelBudget" data-id="${esc(b.num)}" aria-label="מחיקת ${esc(b.num)}">מחיקה</button>`}</td></tr>`).join('');
}
export function usersAdmin(){
  const n = S.adminIds.length;
  return `<div class="stats"><div class="stat"><b>${S.users.length}</b><span>משתמשים רשומים</span></div><div class="stat"><b>${n}</b><span>מנהלים</span></div></div>
  <div class="info">ההרשאה נקבעת לפי החשבון שאיתו נכנסים. כל מי שנרשם הוא לקוח, ורואה רק את ההזמנות שלו. רק מנהל קיים יכול להפוך משתמש רשום למנהל.
  השרת אוכף את זה, ולא רק המסך. אי אפשר להסיר את עצמך, כדי שתמיד יישאר לפחות מנהל אחד.</div>
  <input id="u-q" type="search" placeholder="חיפוש לפי שם, אימייל או מספר תקציב" value="${esc(S.uq)}" aria-label="חיפוש משתמש">
  <p class="mut">שכחו סיסמה? "איפוס" יוצר סיסמה זמנית. מוסרים אותה למשתמש, והוא מחליף אותה ב"הפרטים שלי".</p>
  <table><thead><tr><th>משתמש</th><th>תקציב</th><th>תפקיד</th><th>סיסמה</th></tr></thead><tbody id="ulist">${userRows()}</tbody></table>`;
}
export function userRows(){
  const q = S.uq.trim();
  const list = S.users.filter(u => !q || [u.name, u.email, u.budget].some(x => String(x || '').includes(q)))
    .sort((a, b) => S.adminIds.includes(b.uid) - S.adminIds.includes(a.uid) || String(a.name).localeCompare(String(b.name), 'he'));
  if (!list.length) return '<tr><td colspan="4" class="empty">לא נמצאו משתמשים</td></tr>';
  return list.map(u => {
    const adm = S.adminIds.includes(u.uid), me = u.uid === S.user.uid;
    const ctl = me ? '<span class="mut">מנהל (את/ה)</span>'
      : S.confirm === 'u:' + u.uid ? `<button class="btn acc" data-act="setRole" data-id="${esc(u.uid)}" data-on="${adm ? 0 : 1}">${adm ? 'לאשר הסרה' : 'לאשר מנהל'}</button>`
      : `<button class="btn ${adm ? 'pri' : ''}" data-act="askRole" data-id="${esc(u.uid)}">${adm ? 'מנהל' : 'לקוח'}</button>`;
    return `<tr><td><b>${esc(u.name || '—')}</b><div class="mut" dir="ltr" style="text-align:right">${esc(u.email || '')}</div></td><td dir="ltr">${esc(u.budget || '—')}</td><td>${ctl}</td><td>${passCell(u, me)}</td></tr>`;
  }).join('');
}
export function passCell(u, me){
  if (me) return '<span class="mut">ב"הפרטים שלי"</span>';
  if (S.tempPass?.uid === u.uid) return `<b dir="ltr">${esc(S.tempPass.password)}</b><div class="mut">סיסמה זמנית, מוצגת פעם אחת</div>`;
  return S.confirm === 'p:' + u.uid ? `<button class="btn acc" data-act="resetPass" data-id="${esc(u.uid)}">לאשר איפוס</button>`
    : `<button class="btn" data-act="askResetPass" data-id="${esc(u.uid)}" aria-label="איפוס סיסמה ל${esc(u.name || u.email)}">איפוס</button>`;
}
export function settingsAdmin(){
  const st = S.settings;
  return `<form class="card form" id="setForm" style="max-width:640px">
    <h2>הגדרות הכלבו</h2>
    <label>שם הכלבו<input id="s-name" value="${esc(st.storeName)}"></label>
    <div><b>ימי איסוף קבועים</b><div class="days" style="margin-top:6px">${DAYS.map((d, i) => `<label><input type="checkbox" id="s-day${i}" ${st.pickupDays.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div></div>
    <div class="two"><label>שעות איסוף<input id="s-hours" value="${esc(st.pickupHours)}"></label>
    <label>סגירת הזמנות ביום שלפני האיסוף, בשעה<select id="s-cut">${Array.from({length:24}, (_, h) => `<option value="${h}" ${+st.cutoffHour === h ? 'selected' : ''}>${pad(h)}:00</option>`).join('')}</select></label></div>
    <label>טלפון לוואטסאפ (מוצג בתחתית האתר)<input id="s-phone" type="tel" dir="ltr" value="${esc(st.phone || '')}"></label>
    <label>כתובת נקודת האיסוף<input id="s-addr" value="${esc(st.address || '')}"></label>
    <label>כמה מילים על הכלבו<textarea id="s-about" rows="2">${esc(st.about || '')}</textarea></label>
    <button class="btn pri">שמירת הגדרות</button></form>`;
}
export function exportRows(){
  const bm = new Map(S.budgets.map(b => [b.num, b.label || '']));
  const rows = [['מספר הזמנה','מועד איסוף','שם','מספר תקציב','שם בטבלת התקציבים','טלפון','סטטוס','מוצר','כמות','יחידה','מחיר ליחידה','סכום משוער לשורה']];
  ordersFor(S.aDate).filter(o => o.status !== 'cancelled').forEach(o => o.items.forEach(i =>
    rows.push([shortId(o.id), o.pickup, o.name, o.budget, bm.get(String(o.budget)) ?? 'לא בטבלה', o.phone || '', STATUS[o.status][0], i.name, i.qty, i.unit === 'kg' ? 'ק״ג' : (i.note || 'יח׳'), i.price, (i.qty * i.price).toFixed(2)])));
  return rows;
}
export function exportSheet(){
  const n = exportRows().length - 1;
  return `<div class="scrim" data-act="close"></div><section class="sheet" role="dialog" aria-label="ייצוא">
  <header><h2>ייצוא ל-${dLabel(S.aDate)}</h2><button class="x" data-act="close" aria-label="סגירה">×</button></header>
  <p class="mut">${n} שורות: כל שורה היא מוצר בהזמנה, עם שם ומספר תקציב. מתאים לטעינה למערכת החיוב.</p>
  <button class="btn pri wide" data-act="downloadCSV">הורדת קובץ CSV</button>
  <button class="btn wide" data-act="copyTSV">העתקה להדבקה ישירה באקסל</button></section>`;
}
