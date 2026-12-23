import { DAYS, FLOW, HERO_IMG, STATUS, esc, money } from '../config.js';
import { HERO_SET, ICONS, pic } from '../icons.js';
import { cutoffOf, dLabel, fmtQty, pickupDates, shortId } from '../dates.js';
import { S, cartEst, cartLines, cats, isPicked, shownPicks } from '../state.js';
import { CAT_ICON, UI, art, catIcon, catTitle, eff, isSale, sortP, unitLbl, waNum } from './ui.js';
import { authSheet } from './layout.js';

/* --- חנות (לקוחות ואורחים) --- */
export function shopView(){
  const v = S.user ? S.shopTab : 'cat';
  return `${shopHeader()}
  <main>${v === 'orders' ? pageWrap('ההזמנות שלי', myOrdersView()) : v === 'me' ? pageWrap('הפרטים שלי', meView()) : storefront()}</main>
  ${siteFooter()}${v === 'cat' ? cartBar() : ''}${S.sheet === 'cart' ? cartSheet() : ''}${S.sheet === 'auth' ? authSheet() : ''}`;
}
export const pageWrap = (t, body) => `<div class="wrap page"><button class="back" data-act="home">→ חזרה לחנות</button><h1 class="ptitle">${t}</h1>${body}</div>`;

export function shopHeader(){
  const n = cartLines().length, first = (S.profile?.name || '').split(' ')[0];
  return `<header class="shead"><div class="shead-in">
  <button class="sbrand" data-act="home" aria-label="לדף הבית"><span class="logo">${art('tomato')}</span><span><b>${esc(S.settings.storeName)}</b><small>הזמנות מהכלבו</small></span></button>
  <label class="sbox">${UI.search}<input id="q" type="search" placeholder="חפשו מוצר: עגבנייה, אבוקדו…" value="${esc(S.q)}" aria-label="חיפוש מוצר"></label>
  <nav class="hact" aria-label="חשבון">
    ${S.user ? `${S.admin ? `<button class="hbtn" data-act="switchMode">${UI.gear}<span>ניהול</span></button>` : ''}
      <button class="hbtn ${S.shopTab === 'orders' ? 'on' : ''}" data-act="tab" data-k="shopTab" data-v="orders">${UI.box}<span>ההזמנות שלי</span></button>
      <button class="hbtn ${S.shopTab === 'me' ? 'on' : ''}" data-act="tab" data-k="shopTab" data-v="me">${UI.user}<span>${esc(first || 'החשבון')}</span></button>`
    : `<button class="hbtn" data-act="openAuth">${UI.user}<span>התחברות / הרשמה</span></button>`}
    <button class="hcart" data-act="openCart" aria-label="הסל שלי, ${n} מוצרים">${UI.cart}${n ? `<span class="cnt">${n}</span>` : ''}<span class="ct"><small>הסל שלי</small><b>${money(cartEst())}</b></span></button>
  </nav></div></header>`;
}

export function storefront(){
  return `${S.cat === 'all' && !S.q.trim() ? heroBanner() : ''}
  <div class="wrap"><nav class="cats" aria-label="קטגוריות">${catTiles()}</nav><div id="sf">${sfBody()}</div></div>`;
}
export function heroBanner(){
  const text = `<div class="hero-txt">
    <span class="tag"><i></i>טרי מהשדה · ישר לכלבו</span>
    <h1>${esc(S.settings.storeName)}<br><span>מזמינים בקליק.</span></h1>
    <p>בוחרים ירקות ופירות מהבית, ואוספים הזמנה מוכנה ביום האיסוף.</p>
    <div class="row hero-cta">${S.products.some(p => p.active !== false && isSale(p)) ? '<button class="btn acc" data-act="cat" data-v="sale">למבצעי השבוע</button>' : ''}
    ${S.user ? '' : '<button class="btn" data-act="openAuth">התחברות / הרשמה</button>'}</div></div>`;
  const wave = '<svg class="wave" viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40V20C200 0 400 0 600 18S1000 38 1200 14V40z" fill="currentColor"/></svg>';
  // With a hero image: the picture fills the whole section and the text sits on a frosted card.
  if (HERO_IMG) return `<section class="hero hero-pic"><img class="hero-bg" src="${esc(HERO_IMG)}" alt="" fetchpriority="high">
    <div class="hero-in">${text}</div>${wave}</section>`;
  return `<section class="hero"><div class="hero-in">${text}
    <div class="bowl" aria-hidden="true">${HERO_SET.map(([k, c], i) => `<span style="--d:${(i * .37).toFixed(2)}s;--c:${c}"><svg viewBox="0 0 64 64">${ICONS[k][1]}</svg></span>`).join('')}</div></div>${wave}</section>`;
}
export function catTiles(){
  const live = S.products.filter(p => p.active !== false);
  const tiles = [['all', 'הכל', 'all', '#8bc34a'],
    ...cats().filter(c => live.some(p => p.cat === c)).map(c => [c, c, CAT_ICON[c] || catIcon(c), live.find(p => p.cat === c)?.color || '#8bc34a']),
    ...(live.some(isSale) ? [['sale', 'מבצעי השבוע', 'sale', '#f24b36']] : []),
    ...shownPicks().map(g => ['pick:' + g.id, g.title, 'top', '#ffc531'])];
  return tiles.map(([v, label, k, c]) => `<button class="cat ${S.cat === v && !S.q ? 'on' : ''}" data-act="cat" data-v="${esc(v)}"><span class="cat-i" style="--c:${esc(c)}">${art(k)}</span><span>${esc(label)}</span></button>`).join('');
}
export function sfBody(){
  const q = S.q.trim();
  let ps = S.products.filter(p => p.active !== false);
  const picks = shownPicks(), group = S.cat.startsWith('pick:') ? picks.find(g => 'pick:' + g.id === S.cat) : null;
  if (S.cat.startsWith('pick:') && !group) S.cat = 'all'; // the group's dates ended
  if (q || S.cat !== 'all') {
    if (q) ps = ps.filter(p => p.name.includes(q));
    else if (S.cat === 'sale') ps = ps.filter(isSale);
    else if (group) ps = group.items;
    else ps = ps.filter(p => p.cat === S.cat);
    return `<div class="sec-h"><h2>${q ? `תוצאות עבור „${esc(q)}”` : esc(group ? group.title : catTitle(S.cat))}</h2><span class="mut">${ps.length} מוצרים</span></div>
    <div class="grid">${sortP(ps).map(pCard).join('') || '<p class="empty">לא נמצאו מוצרים. נסו מילה אחרת.</p>'}</div>`;
  }
  const sale = ps.filter(isSale);
  return `${picks.map(g => psec(g.title, 'pick:' + g.id, g.items, true)).join('')}${sale.length ? psec('מבצעי השבוע', 'sale', sale, true) : ''}
  ${cats().filter(c => ps.some(p => p.cat === c)).map(c => psec(c, c, ps.filter(p => p.cat === c))).join('')}`;
}
export const psec = (title, key, list, row) => `<section class="psec ${row ? (key === 'sale' ? 'hl-sale' : 'hl-top') : ''}"><div class="sec-h"><h2>${esc(title)}</h2>
  <button class="more" data-act="cat" data-v="${esc(key)}">לכל ${row ? 'המוצרים' : 'ה' + esc(title)} ←</button></div>
  <div class="${row ? 'hrow' : 'grid'}">${sortP(list).map(pCard).join('')}</div></section>`;

export const stepper = (p, q) => `<div class="step"><button data-act="inc" data-id="${esc(p.id)}" aria-label="הוספת ${esc(p.name)}">+</button><span>${fmtQty(q, p.unit, p.note)}</span><button data-act="dec" data-id="${esc(p.id)}" aria-label="הפחתת ${esc(p.name)}">−</button></div>`;
export function pCard(p){
  const q = S.cart[p.id] || 0, sale = isSale(p);
  return `<article class="pc ${q ? 'in' : ''}"><div class="badges">${sale ? `<span class="b-sale">${esc(p.promo || 'מבצע')}</span>` : ''}${isPicked(p) ? '<span class="b-top">מומלץ</span>' : ''}</div>
  ${pic(p)}<h3>${esc(p.name)}</h3>
  <p class="pr">${money(eff(p))} <small>${unitLbl(p)}</small>${sale ? ` <s>${money(p.price)}</s>` : ''}</p>
  ${q ? stepper(p, q) : `<button class="btn add" data-act="inc" data-id="${esc(p.id)}">${UI.plus}הוספה לסל</button>`}</article>`;
}
export function cartBar(){
  const ls = cartLines(); if (!ls.length || S.sheet) return '';
  return `<div class="cartbar"><button class="btn acc" data-act="openCart"><span>לסל · ${ls.length} מוצרים</span><span>כ-${money(cartEst())}</span></button></div>`;
}
export function cartSheet(){
  const ls = cartLines(), dates = pickupDates(S.settings, 3);
  return `<div class="scrim" data-act="close"></div><section class="sheet drawer" role="dialog" aria-label="הסל שלך">
  <header><h2>הסל שלך <small>(${ls.length})</small></h2><button class="x" data-act="close" aria-label="סגירה">×</button></header>
  ${ls.length ? ls.map(({p, q}) => `<div class="line">${pic(p, 'pic sm')}<div><b>${esc(p.name)}</b><div class="mut">${money(eff(p))} ${unitLbl(p)}</div></div>${stepper(p, q)}<b class="lt">${money(q * eff(p))}</b></div>`).join('')
    : `<div class="cempty"><span>${art('all')}</span><b>הסל עדיין ריק</b><p class="mut">מוסיפים מוצרים מהחנות, והם יופיעו כאן.</p></div>`}
  ${ls.length ? `<div class="cart-clear">${S.confirm === 'emptyCart'
      ? '<span class="mut">להוציא את כל המוצרים מהסל?</span><button class="btn acc" data-act="emptyCart">כן, לרוקן</button><button class="btn" data-act="keepCart">ביטול</button>'
      : '<button class="btn ghost" data-act="askEmptyCart">ריקון הסל</button>'}</div>
  <p class="tot"><span>סכום משוער</span><b>${money(cartEst())}</b></p>
  <p class="hint">המחיר הסופי נקבע בשקילה בזמן הליקוט. החיוב דרך מספר התקציב, לא באתר.</p>
  ${S.user ? `${dates.length ? `<label>מועד איסוף<select id="o-date">${dates.map(k => `<option value="${k}">${dLabel(k)}, ${esc(S.settings.pickupHours)}</option>`).join('')}</select></label>` : '<p class="err">אין כרגע מועד איסוף פתוח להזמנות</p>'}
    <label>מספר תקציב<input id="o-budget" inputmode="numeric" dir="ltr" value="${esc(S.profile?.budget || '')}"></label>
    <label>הערה לכלבו (לא חובה)<textarea id="o-note" rows="2" placeholder="למשל: אבוקדו בשל לאכילה מיידית"></textarea></label>
    <button class="btn acc wide" data-act="submitOrder" ${dates.length ? '' : 'disabled'}>שליחת ההזמנה</button>`
  : `<div class="card login-cta"><b>כמעט שם!</b><p class="mut">כדי לשלוח את ההזמנה צריך להתחבר או להירשם. הסל נשמר.</p><button class="btn acc wide" data-act="openAuth" data-v="cart">התחברות להשלמת ההזמנה</button></div>`}` : ''}
  </section>`;
}
export function progress(st){
  if (st === 'cancelled') return '';
  const i = FLOW.indexOf(st);
  return `<div class="prog">${FLOW.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div><div class="prog-l">${FLOW.map(s => `<span>${STATUS[s][0]}</span>`).join('')}</div>`;
}
export const badge = st => `<span class="badge ${STATUS[st][1]}">${STATUS[st][0]}</span>`;
export const itemsList = o => `<ul class="items">${o.items.map(i => `<li><span>${esc(i.name)}</span><b>${fmtQty(i.qty, i.unit, i.note)}</b></li>`).join('')}</ul>`;
export function myOrdersView(){
  const os = S.orders.filter(o => o.uid === S.user.uid).sort((a, b) => b.createdAt - a.createdAt);
  if (!os.length) return '<div class="cempty"><span>' + art('all') + '</span><b>עדיין אין הזמנות</b><button class="btn pri" data-act="home">לחנות</button></div>';
  return `<div class="olist">${os.map(o => {
    const canCancel = o.status === 'new' && new Date() < cutoffOf(o.pickup, S.settings);
    return `<article class="oc st-${o.status}"><header><div><h3>איסוף ${dLabel(o.pickup)}</h3><p class="mut">הזמנה #${shortId(o.id)} · תקציב ${esc(o.budget)}</p></div>${badge(o.status)}</header>
    ${progress(o.status)}${itemsList(o)}${o.note ? `<p class="note">${esc(o.note)}</p>` : ''}
    <footer><span>סכום משוער ${money(o.est)}</span><div class="row">
      <button class="btn" data-act="reorder" data-id="${esc(o.id)}">להזמין שוב</button>
      ${canCancel ? (S.confirm === o.id ? `<button class="btn acc" data-act="cancelMine" data-id="${esc(o.id)}">לאשר ביטול</button>` : `<button class="btn" data-act="askCancel" data-id="${esc(o.id)}">ביטול</button>`) : ''}
    </div></footer></article>`;
  }).join('')}</div>`;
}
export function meView(){
  const p = S.profile || {};
  return `<form class="card form" id="meForm" style="max-width:520px">
    <label>שם מלא<input id="m-name" value="${esc(p.name || '')}"></label>
    <label>מספר תקציב<input id="m-budget" inputmode="numeric" dir="ltr" value="${esc(p.budget || '')}"></label>
    <label>טלפון<input id="m-phone" type="tel" dir="ltr" value="${esc(p.phone || '')}"></label>
    <p class="mut">אימייל: <span dir="ltr">${esc(S.user.email || '')}</span></p>
    <div class="row"><button class="btn pri">שמירה</button><button type="button" class="btn" data-act="logout">יציאה מהחשבון</button></div></form>
  <form class="card form" id="pwForm" style="max-width:520px"><b>החלפת סיסמה</b>
    <label>הסיסמה הנוכחית (או הזמנית)<input id="pw-cur" type="password" autocomplete="current-password" dir="ltr"></label>
    <label>סיסמה חדשה<input id="pw-new" type="password" autocomplete="new-password" dir="ltr"></label>
    <p class="err" id="pwErr"></p><button class="btn">החלפת סיסמה</button></form>`;
}
export function siteFooter(){
  const st = S.settings, days = st.pickupDays.map(d => DAYS[d]).join(' ו');
  return `<footer class="sfoot"><div class="sfoot-in">
  <div><div class="fbrand"><span class="logo">${art('tomato')}</span><b>${esc(st.storeName)}</b></div><p>${esc(st.about || 'ירקות ופירות טריים לחברי הקהילה. מזמינים באתר, ואוספים הזמנה מוכנה מהכלבו.')}</p></div>
  <div><h4>איסוף</h4><ul><li>${UI.cal}בימי ${esc(days)}</li><li>${UI.clock}${esc(st.pickupHours)}</li>${st.address ? `<li>${UI.pin}${esc(st.address)}</li>` : ''}</ul></div>
  <div><h4>איך זה עובד</h4><ol><li>בוחרים מוצרים לסל</li><li>בוחרים מועד איסוף ושולחים</li><li>אוספים מוכן מהכלבו</li><li>החיוב לפי שקילה, דרך מספר התקציב</li></ol></div>
  <div><h4>יש שאלה?</h4>${st.phone ? `<a class="wa" href="https://wa.me/${waNum(st.phone)}">${UI.chat}וואטסאפ לכלבו</a><p class="mut" dir="ltr" style="text-align:right">${esc(st.phone)}</p>` : '<p>פנו לצוות הכלבו</p>'}</div>
  </div><div class="sfoot-b">© ${new Date().getFullYear()} ${esc(st.storeName)} · מערכת הזמנות קהילתית</div></footer>`;
}
