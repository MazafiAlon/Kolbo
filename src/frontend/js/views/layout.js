import { $, esc } from '../config.js';
import { ICONS } from '../icons.js';
import { S, isMgrView } from '../state.js';
import { shopView } from './shop.js';
import { adminView } from './admin.js';

export function render(){
  const a = $('#app');
  if (!S.ready) { a.innerHTML = '<div class="load">טוען…</div>'; return; }
  if (S.user && !S.admin && !S.profile?.budget) { a.innerHTML = setupView(); return; }
  a.innerHTML = S.user && isMgrView() ? adminView() : shopView();
}

export function authSheet(){
  const up = S.authMode === 'up';
  return `<div class="scrim" data-act="close"></div><section class="sheet auth" role="dialog" aria-label="התחברות"><form class="form" id="authForm" novalidate>
  <header><div><h2>${up ? 'נעים להכיר!' : 'טוב שחזרתם'}</h2><p class="mut">${up ? 'כמה פרטים, ואפשר להזמין' : 'נכנסים וממשיכים להזמין'}</p></div><button type="button" class="x" data-act="close" aria-label="סגירה">×</button></header>
  <div class="seg"><button type="button" data-act="authMode" data-v="in" class="${up ? '' : 'on'}">כניסה</button><button type="button" data-act="authMode" data-v="up" class="${up ? 'on' : ''}">הרשמה</button></div>
  ${up ? `<label>שם מלא<input id="f-name" autocomplete="name"></label>
    <label>מספר תקציב<input id="f-budget" inputmode="numeric" dir="ltr"></label>
    <label>טלפון (לא חובה)<input id="f-phone" type="tel" autocomplete="tel" dir="ltr"></label>` : ''}
  <label>אימייל<input id="f-email" type="email" autocomplete="email" dir="ltr"></label>
  <label>סיסמה<input id="f-pass" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" dir="ltr"></label>
  <p class="err" id="authErr"></p>
  <button class="btn pri wide">${up ? 'יצירת חשבון' : 'כניסה'}</button>
  ${up ? '' : '<button type="button" class="link" data-act="reset">שכחתי סיסמה</button>'}
  </form></section>`;
}

export function setupView(){
  const p = S.profile || {};
  return `${topBar()}<main class="narrow" style="margin-top:24px"><form class="card form" id="profForm">
    <h2>עוד רגע מתחילים</h2><p class="mut">צריך מספר תקציב כדי שהכלבו יוכל לחייב את ההזמנות.</p>
    <label>שם מלא<input id="p-name" value="${esc(p.name || S.user.name || '')}"></label>
    <label>מספר תקציב<input id="p-budget" inputmode="numeric" dir="ltr" value="${esc(p.budget || '')}"></label>
    <label>טלפון (לא חובה)<input id="p-phone" type="tel" dir="ltr" value="${esc(p.phone || '')}"></label>
    <p class="err" id="profErr"></p><button class="btn pri wide">שמירה והמשך</button>
    <button type="button" class="link" data-act="logout">יציאה</button></form></main>`;
}

export function topBar(){
  const name = S.profile?.name || S.user?.email || '';
  return `<header class="top"><div class="brand"><div class="logo" aria-hidden="true"><svg viewBox="0 0 64 64">${ICONS.tomato[1]}</svg></div>
  <div><b>${esc(S.settings.storeName)}</b><div class="who">${esc(name)}${S.admin ? '<span class="role">מנהל</span>' : ''}</div></div></div>
  <div class="row">${S.admin ? `<button class="btn" data-act="switchMode">${isMgrView() ? 'לחנות' : 'לוח ניהול'}</button>` : ''}
  <button class="btn" data-act="logout">יציאה</button></div></header>`;
}
export const tabBtn = (key, v, label) => `<button class="${S[key] === v ? 'on' : ''}" data-act="tab" data-k="${key}" data-v="${v}">${label}</button>`;
