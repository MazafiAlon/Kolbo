import { $, DAYS, STATUS } from './config.js';
import { dLabel, fmtQty } from './dates.js';
import { store } from './api.js';
import { ERR, S, cartLines, parseBudgets, prodById, saveCart, toast } from './state.js';
import { eff } from './views/ui.js';
import { render } from './views/layout.js';
import { budgetRows, exportRows, pickData, reportDetailRows, reportRows, userRows } from './views/admin.js';

const toTSV = rows => rows.map(r => r.map(c => String(c).replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
function downloadCSV(rows, filename){
  const csv = '\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'})); a.download = filename; document.body.append(a); a.click(); a.remove(); } catch {}
  toast('אם ההורדה לא התחילה, השתמשו בהעתקה');
}

/* ===== פעולות ===== */
export async function reload(){
  const [p, s, k] = await Promise.all([store.products(), store.settings(), store.picks()]);
  S.products = p; S.settings = s; S.picks = k;
  S.orders = S.admin ? await store.allOrders() : await store.myOrders(S.user.uid);
  S.budgets = S.admin ? await store.budgets() : [];
  if (S.admin) [S.users, S.adminIds] = await Promise.all([store.users(), store.admins()]);
}
export function syncEdit(){
  const v = id => $(id)?.value;
  if ($('#e-name')) Object.assign(S.edit, {name:v('#e-name').trim(), cat:v('#e-cat').trim(), unit:v('#e-unit'), price:v('#e-price') === '' ? '' : parseFloat(v('#e-price')), note:v('#e-note').trim(), color:v('#e-color'), icon:v('#e-icon'), sale:v('#e-sale') === '' ? '' : parseFloat(v('#e-sale')), promo:v('#e-promo').trim()});
  return S.edit;
}
export function syncPick(){
  if (!$('#k-title')) return S.edit;
  Object.assign(S.edit, {title:$('#k-title').value.trim(), starts:$('#k-from').value, ends:$('#k-to').value,
    products:[...document.querySelectorAll('#pickForm [data-pid]:checked')].map(i => i.dataset.pid)});
  return S.edit;
}
export async function copy(text, ok){ try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast('ההעתקה נחסמה בדפדפן הזה', true); } }

export const A = {
  authMode: v => { S.authMode = v; render(); },
  reset: () => toast('לאיפוס סיסמה פנו לצוות הכלבו. הם ייתנו לכם סיסמה זמנית'),
  logout: async () => { S.mode = 'admin'; S.authMode = 'in'; S.aDate = null; S.shopTab = 'cat'; await store.signOut(); },
  switchMode: () => { S.mode = S.mode === 'admin' ? 'shop' : 'admin'; S.sheet = null; render(); },
  tab: (v, b) => { S[b.dataset.k] = v; S.sheet = null; S.confirm = null; S.tempPass = null; render(); scrollTo(0, 0); },
  cat: v => { S.cat = v; S.q = ''; S.shopTab = 'cat'; render(); if (v !== 'all') $('.cats')?.scrollIntoView({block:'start'}); },
  home: () => { S.cat = 'all'; S.q = ''; S.shopTab = 'cat'; S.sheet = null; render(); scrollTo(0, 0); },
  openAuth: v => { S.afterAuth = v === 'cart' ? 'cart' : null; S.sheet = 'auth'; render(); },
  inc: id => { const p = prodById(id); S.cart[id] = Math.round(((S.cart[id] || 0) + (p.unit === 'kg' ? 0.5 : 1)) * 10) / 10; saveCart(); render(); },
  dec: id => { const p = prodById(id); const q = Math.round(((S.cart[id] || 0) - (p.unit === 'kg' ? 0.5 : 1)) * 10) / 10; if (q > 0) S.cart[id] = q; else delete S.cart[id]; saveCart(); render(); },
  openCart: () => { S.sheet = 'cart'; render(); },
  close: () => { S.sheet = null; S.edit = null; S.confirm = null; render(); },
  async submitOrder(_, b){
    const budget = $('#o-budget').value.trim(), pickup = $('#o-date')?.value, note = $('#o-note').value.trim();
    if (!await store.checkBudget(budget)) return toast(ERR['budget/not-found'], true);
    const items = cartLines().map(({p, q}) => ({pid:p.id, name:p.name, unit:p.unit, note:p.note || '', qty:q, price:eff(p)}));
    b.disabled = true;
    await store.createOrder({uid:S.user.uid, name:S.profile?.name || S.user.email, budget, phone:S.profile?.phone || '', items,
      est:Math.round(items.reduce((s, i) => s + i.qty * i.price, 0) * 100) / 100, pickup, note, status:'new', createdAt:Date.now(), updatedAt:Date.now()});
    if (budget !== S.profile?.budget) { await store.saveProfile(S.user.uid, {budget}); S.profile = {...S.profile, budget}; }
    S.cart = {}; saveCart(); S.sheet = null; S.shopTab = 'orders';
    await reload(); render(); scrollTo(0, 0); toast('ההזמנה נשלחה לכלבו');
  },
  askEmptyCart: () => { S.confirm = 'emptyCart'; render(); },
  keepCart: () => { S.confirm = null; render(); },
  emptyCart: () => { S.cart = {}; saveCart(); S.confirm = null; render(); toast('הסל רוקן'); },
  reorder: id => { const o = S.orders.find(x => x.id === id); let miss = 0;
    o.items.forEach(i => prodById(i.pid)?.active !== false && prodById(i.pid) ? S.cart[i.pid] = i.qty : miss++);
    saveCart(); S.shopTab = 'cat'; S.sheet = 'cart'; render(); if (miss) toast(`${miss} מוצרים כבר לא זמינים`, true); },
  askCancel: id => { S.confirm = id; render(); },
  async cancelMine(id){ await store.updateOrder(id, {status:'cancelled', updatedAt:Date.now()}); S.confirm = null; await reload(); render(); toast('ההזמנה בוטלה'); },
  async setStatus(_, b){ const v = b.dataset.v; await store.updateOrder(b.dataset.id, {status:v, updatedAt:Date.now()}); S.confirm = null; await reload(); render(); toast(`הסטטוס עודכן: ${STATUS[v][0]}`); },
  aStatus: v => { S.aStatus = v; render(); },
  async refresh(){ await reload(); render(); toast('הנתונים עודכנו'); },
  export: () => { S.sheet = 'export'; render(); },
  downloadCSV: () => downloadCSV(exportRows(), `orders-${S.aDate}.csv`),
  copyTSV: () => copy(toTSV(exportRows()), 'הועתק. הדביקו בגיליון אקסל ריק'),
  rRange: v => { [S.rFrom, S.rTo] = v.split('|'); S.rOpen = null; render(); },
  rOnlyDone: v => { S.rOnlyDone = v === '1'; S.rOpen = null; render(); },
  rOpen: v => { S.rOpen = S.rOpen === v ? null : v; render(); },
  rExport: () => { S.sheet = 'rexport'; render(); },
  rDownload: v => v === 'detail' ? downloadCSV(reportDetailRows(), `budgets-detail-${S.rFrom}_${S.rTo}.csv`)
    : downloadCSV(reportRows(), `budgets-${S.rFrom}_${S.rTo}.csv`),
  rCopy: () => copy(toTSV(reportRows()), 'הסיכום הועתק. הדביקו בגיליון אקסל ריק'),
  copyPick: () => copy(`רשימת ליקוט ל${dLabel(S.aDate)}\n` + pickData().map(r => `${r.name}: ${fmtQty(r.qty, r.unit, r.note)}`).join('\n'), 'הרשימה הועתקה'),
  editProd: id => { S.edit = id ? {...prodById(id)} : {name:'', cat:'ירקות', unit:'kg', price:'', note:'', color:'#4f8a3a', active:true}; S.sheet = 'prod'; S.confirm = null; render(); },
  rmPhoto: () => { syncEdit(); S.edit.photo = ''; render(); },
  askRole: uid => { S.confirm = 'u:' + uid; $('#ulist').innerHTML = userRows(); },
  askResetPass: uid => { S.confirm = 'p:' + uid; S.tempPass = null; $('#ulist').innerHTML = userRows(); },
  async resetPass(uid){
    const {password} = await store.resetPassword(uid);
    S.confirm = null; S.tempPass = {uid, password}; $('#ulist').innerHTML = userRows(); toast('נוצרה סיסמה זמנית');
  },
  async setRole(uid, b){
    await store.setAdmin(uid, b.dataset.on === '1'); S.confirm = null; await reload(); render();
    toast(b.dataset.on === '1' ? 'המשתמש הוגדר כמנהל' : 'הרשאת הניהול הוסרה');
  },
  async toggleProd(id){ const p = prodById(id); await store.saveProduct({...p, active:p.active === false}); await reload(); render(); },
  askDel: () => { S.confirm = 'del'; render(); },
  async delProd(){ await store.deleteProduct(S.edit.id); S.sheet = null; S.edit = null; S.confirm = null; await reload(); render(); toast('המוצר נמחק'); },
  editPick: id => { const g = S.picks.find(x => x.id === id); S.edit = g ? {...g, products:[...g.products]} : {title:'', starts:'', ends:'', products:[]}; S.sheet = 'pick'; S.confirm = null; render(); },
  dupPick: id => { const g = S.picks.find(x => x.id === id); S.edit = {title:g.title, starts:'', ends:'', products:[...g.products]}; S.sheet = 'pick'; S.confirm = null; render(); toast('עותק חדש: בחרו תאריכים ושמרו'); },
  askDelPick: () => { syncPick(); S.confirm = 'delpick'; render(); },
  async delPick(){ await store.deletePick(S.edit.id); S.sheet = null; S.edit = null; S.confirm = null; await reload(); render(); toast('הקבוצה נמחקה'); },
  async seedProducts(){ await store.seedProducts(); await reload(); render(); toast('נטענו מוצרים לדוגמה'); },
  async importBudgets(_, b){
    const {ok, skipped} = parseBudgets($('#b-paste').value);
    if (!ok.length) return toast('לא נמצאו מספרי תקציב בטקסט', true);
    b.disabled = true;
    await store.importBudgets(ok, $('#b-replace').checked);
    await reload(); render(); toast(`יובאו ${ok.length} מספרים${skipped ? `, ${skipped} שורות דולגו` : ''}`);
  },
  async toggleBudget(n){ const x = S.budgets.find(b => b.num === n); await store.saveBudget({...x, active:x.active === false}); await reload(); render(); },
  askDelBudget: n => { S.confirm = 'b:' + n; $('#blist').innerHTML = budgetRows(); },
  async delBudget(n){ await store.deleteBudget(n); S.confirm = null; await reload(); render(); toast('המספר נמחק'); }
};

export const FORMS = {
  async authForm(){
    const email = $('#f-email').value.trim(), pass = $('#f-pass').value, err = $('#authErr');
    if (!email || !pass) { err.textContent = 'צריך למלא אימייל וסיסמה'; return; }
    if (S.authMode === 'up'){
      const name = $('#f-name').value.trim(), budget = $('#f-budget').value.trim(), phone = $('#f-phone').value.trim();
      if (!name) { err.textContent = 'צריך למלא שם'; return; }
      if (!budget) { err.textContent = 'צריך למלא מספר תקציב'; return; }
      S.pending = {name, phone, budget:''};
      await store.signUp(email, pass, {name, budget, phone});
      S.pending.budget = budget; if (S.profile && !S.profile.budget) S.profile.budget = budget; render();
    } else await store.signIn(email, pass);
  },
  async profForm(){
    const name = $('#p-name').value.trim(), budget = $('#p-budget').value.trim(), phone = $('#p-phone').value.trim();
    if (!name || !budget) { $('#profErr').textContent = 'צריך למלא שם ומספר תקציב'; return; }
    if (!await store.checkBudget(budget)) { $('#profErr').textContent = ERR['budget/not-found']; return; }
    await store.saveProfile(S.user.uid, {name, budget, phone, email:S.user.email}); S.profile = {...S.profile, name, budget, phone}; render();
  },
  async meForm(){
    const name = $('#m-name').value.trim(), budget = $('#m-budget').value.trim(), phone = $('#m-phone').value.trim();
    if (!name || !budget) return toast('צריך למלא שם ומספר תקציב', true);
    if (!await store.checkBudget(budget)) return toast(ERR['budget/not-found'], true);
    await store.saveProfile(S.user.uid, {name, budget, phone}); S.profile = {...S.profile, name, budget, phone}; toast('הפרטים נשמרו');
  },
  async prodForm(){
    const name = $('#e-name').value.trim(), cat = $('#e-cat').value.trim(), price = parseFloat($('#e-price').value);
    if (!name || !cat || !(price >= 0)) { $('#prodErr').textContent = 'צריך למלא שם, קטגוריה ומחיר'; return; }
    const p = {...syncEdit(), name, cat, price};
    await store.saveProduct(p); S.sheet = null; S.edit = null; await reload(); render(); toast('המוצר נשמר');
  },
  async pickForm(){
    const g = syncPick(), err = $('#pickErr');
    if (!g.title) { err.textContent = 'צריך כותרת לקבוצה'; return; }
    if (g.starts && g.ends && g.starts > g.ends) { err.textContent = 'תאריך הסיום לפני תאריך ההתחלה'; return; }
    if (!g.products.length) { err.textContent = 'צריך לבחור לפחות מוצר אחד'; return; }
    await store.savePick(g); S.sheet = null; S.edit = null; await reload(); render(); toast('הקבוצה נשמרה');
  },
  async pwForm(){
    const cur = $('#pw-cur').value, next = $('#pw-new').value;
    if (!cur || next.length < 6) { $('#pwErr').textContent = 'צריך את הסיסמה הנוכחית וסיסמה חדשה של 6 תווים לפחות'; return; }
    await store.changePassword(cur, next); $('#pw-cur').value = $('#pw-new').value = ''; $('#pwErr').textContent = ''; toast('הסיסמה הוחלפה');
  },
  async budForm(){
    const num = $('#nb-num').value.trim(), label = $('#nb-label').value.trim();
    if (!/^[\w-]{1,30}$/.test(num)) return toast('מספר תקציב לא תקין', true);
    await store.saveBudget({num, label, active:true}); await reload(); render(); toast('נוסף לטבלה');
  },
  async setForm(){
    const s = {storeName:$('#s-name').value.trim() || 'הכלבו', pickupDays:DAYS.map((_, i) => i).filter(i => $('#s-day' + i).checked),
      pickupHours:$('#s-hours').value.trim(), cutoffHour:+$('#s-cut').value, phone:$('#s-phone').value.trim(), address:$('#s-addr').value.trim(), about:$('#s-about').value.trim()};
    if (!s.pickupDays.length) return toast('צריך לבחור לפחות יום איסוף אחד', true);
    await store.saveSettings(s); S.settings = s; S.aDate = null; render(); toast('ההגדרות נשמרו');
  }
};
