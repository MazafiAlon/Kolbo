/* ===== חיבור לשרת (Node.js API) =====
   כל הנתונים נשמרים בשרת. ההרשאות נאכפות שם, לא בדפדפן. */
function apiStore(){
  let me = {user:null}, cb = () => {};
  async function call(method, path, body){
    const r = await fetch('/api' + path, {method, credentials:'same-origin',
      headers: body === undefined ? {} : {'Content-Type':'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)});
    const data = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) { const e = new Error(data?.error?.message || 'שגיאת שרת'); e.code = data?.error?.code || 'server-error'; throw e; }
    return data;
  }
  const get = p => call('GET', p), post = (p, b = {}) => call('POST', p, b), put = (p, b = {}) => call('PUT', p, b), del = p => call('DELETE', p);
  const setMe = m => { me = m; cb(m.user); };
  const enc = encodeURIComponent;
  return {
    async onAuth(f){ cb = f; try { me = await get('/me'); } catch { me = {user:null}; } f(me.user); },
    async signIn(email, pass){ setMe(await post('/auth/login', {email, password:pass})); },
    async signUp(email, pass, prof){ setMe(await post('/auth/signup', {email, password:pass, ...prof})); },
    async signOut(){ await post('/auth/logout'); setMe({user:null}); },
    async getProfile(id){ return me.user?.uid === id ? me.profile : null; },
    async saveProfile(id, d){ const p = {...me.profile, ...d}; me = await put('/me/profile', {name:p.name, budget:p.budget, phone:p.phone}); },
    async isAdmin(id){ return me.user?.uid === id && !!me.admin; },
    users: () => get('/users'),
    admins: () => get('/admins'),
    setAdmin: (id, on) => on ? put('/admins/' + enc(id)) : del('/admins/' + enc(id)),
    resetPassword: id => post(`/users/${enc(id)}/reset-password`),
    changePassword: (current, password) => put('/me/password', {current, password}),
    products: () => get('/products'),
    saveProduct: p => p.id ? put('/products/' + enc(p.id), p) : post('/products', p),
    deleteProduct: id => del('/products/' + enc(id)),
    seedProducts: () => post('/products/seed'),
    picks: () => get('/picks'),
    savePick: g => g.id ? put('/picks/' + enc(g.id), g) : post('/picks', g),
    deletePick: id => del('/picks/' + enc(id)),
    settings: () => get('/settings'),
    saveSettings: s => put('/settings', s),
    createOrder: o => post('/orders', {budget:o.budget, pickup:o.pickup, note:o.note, items:o.items.map(i => ({pid:i.pid, qty:i.qty}))}),
    myOrders: () => get('/orders/mine'),
    allOrders: () => get('/orders'),
    updateOrder: (id, patch) => call('PATCH', '/orders/' + enc(id), {status:patch.status}),
    budgets: () => get('/budgets'),
    async checkBudget(n){ n = String(n ?? '').trim(); if (!n) return false; return (await get(`/budgets/${enc(n)}/check`)).ok; },
    saveBudget: b => put('/budgets/' + enc(b.num), {label:b.label, active:b.active !== false}),
    deleteBudget: n => del('/budgets/' + enc(n)),
    importBudgets: (list, replace) => post('/budgets/import', {list, replace})
  };
}

export const store = apiStore();
