import { $, money } from './config.js';
import { toPhoto } from './icons.js';
import { store } from './api.js';
import { S, errMsg, prodById, toast } from './state.js';
import { render } from './views/layout.js';
import { catTiles, sfBody } from './views/shop.js';
import { budgetRows, orderCards, userRows } from './views/admin.js';
import { A, FORMS, reload, syncEdit } from './actions.js';

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const f = A[b.dataset.act]; if (!f) return;
  e.preventDefault();
  try { await f(b.dataset.id ?? b.dataset.v, b); } catch (err) { toast(errMsg(err), true); b.disabled = false; }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = FORMS[e.target.id]; if (!f) return;
  const btn = e.target.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
  try { await f(); } catch (err) { const el = e.target.querySelector('.err'); el?.isConnected ? el.textContent = errMsg(err) : toast(errMsg(err), true); }
  if (btn?.isConnected) btn.disabled = false;
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') {
    const hadHero = !!$('.hero'); S.q = e.target.value;
    if (S.shopTab !== 'cat' || hadHero !== (S.cat === 'all' && !S.q.trim())) { S.shopTab = 'cat'; render(); const i = $('#q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
    else { $('#sf').innerHTML = sfBody(); $('.cats').innerHTML = catTiles(); }
  }
  if (e.target.id === 'a-q') { S.aq = e.target.value; $('#olist').innerHTML = orderCards(); }
  if (e.target.id === 'u-q') { S.uq = e.target.value; $('#ulist').innerHTML = userRows(); }
  if (e.target.id === 'b-q') { S.bq = e.target.value; $('#blist').innerHTML = budgetRows(); }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'a-date') { S.aDate = e.target.value; render(); }
  if (e.target.dataset.price) {
    const p = prodById(e.target.dataset.price), v = parseFloat(e.target.value);
    if (!(v >= 0)) { e.target.value = p.price; return toast('מחיר לא תקין', true); }
    if (v === p.price) return;
    try { await store.saveProduct({...p, price:v}); p.price = v; toast(`המחיר של ${p.name} עודכן ל-${money(v)}`); }
    catch (err) { e.target.value = p.price; toast(errMsg(err), true); }
  }
  if (e.target.id === 'e-icon') { syncEdit(); render(); }
  if (e.target.id === 'e-photo' && e.target.files[0]) {
    try { syncEdit(); S.edit.photo = await toPhoto(e.target.files[0]); render(); } catch { toast('לא הצלחנו לקרוא את התמונה', true); }
  }
  if (e.target.id === 'b-file' && e.target.files[0]) {
    const buf = await e.target.files[0].arrayBuffer();
    let text; try { text = new TextDecoder('utf-8', {fatal:true}).decode(buf); } catch { text = new TextDecoder('windows-1255').decode(buf); }
    $('#b-paste').value = text.replace(/^\ufeff/, ''); toast('הקובץ נטען. בדקו ולחצו ייבוא');
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.sheet) A.close(); });

(async () => {
  try { S.settings = await store.settings(); }
  catch { $('#app').innerHTML = '<p class="load">לא הצלחנו להתחבר לשרת. נסו לרענן את הדף.</p>'; return; }
  store.onAuth(async u => {
    S.user = u; S.profile = null; S.admin = false; S.sheet = u && S.afterAuth ? S.afterAuth : null; S.afterAuth = null;
    try {
      if (u) { [S.profile, S.admin] = await Promise.all([store.getProfile(u.uid), store.isAdmin(u.uid)]); S.profile ||= S.pending; await reload(); }
      else { S.products = await store.products(); S.orders = []; S.budgets = []; S.users = []; }
    } catch (e) { toast(errMsg(e), true); }
    S.ready = true; render();
  });
})();
