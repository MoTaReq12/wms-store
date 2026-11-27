const express = require('express'), crypto = require('crypto'), path = require('path');
const store = require('./store'), app = express();
app.use(express.json({ limit: '200kb' }));

const PW = process.env.ADMIN_PASSWORD || 'admin123', SECRET = process.env.SECRET || PW + '#wms';
const sign = e => e + '.' + crypto.createHmac('sha256', SECRET).update(String(e)).digest('hex');
const valid = t => { t = t || ''; return +t.split('.')[0] > Date.now() && t === sign(t.split('.')[0]) };
const WH = { MAIN: 'المخزن الرئيسي', SHIRT: 'القميص', SUIT: 'البدلة', JACKET: 'الجاكيت', PANTS: 'البنطلون', ACC: 'الاكسسوار', SHOES: 'الحذاء' };
const TYPES = ['IN_PURCHASE', 'IN_TRANSFER', 'OUT_SALE', 'RETURN_IN', 'RETURN_OUT', 'DAMAGED', 'TRANSFER'];
const n = x => +x || 0, K = (w, c) => w + '|' + c;
const h = f => (q, s) => f(q, s).catch(e => { console.error(e); s.status(500).json({ error: e.message }) });
const bad = (s, m) => s.status(400).json({ error: m });
let snap, at = 0;

async function load() {
  if (snap && Date.now() - at < 10000) return snap;
  const d = await store.data(), I = d.items || [], M = d.movements || [], C = d.counts || [];
  const m = {}, cnt = {};
  for (const x of M) {
    const o = m[K(x.wh, x.code)] ??= ({ in: 0, out: 0, dmg: 0, ret: 0 }), q = n(x.qty);
    if (String(x.type).startsWith('IN_')) o.in += q;
    else if (String(x.type).startsWith('OUT_') || x.type === 'RETURN_OUT') o.out += q;
    else if (x.type === 'DAMAGED') o.dmg += q;
    else if (x.type === 'RETURN_IN') o.ret += q;
  }
  for (const c of C) cnt[K(c.wh, c.code)] = c;
  const items = I.map(i => {
    const o = m[K(i.wh, i.code)] || { in: 0, out: 0, dmg: 0, ret: 0 }, c = cnt[K(i.wh, i.code)];
    const r = { ...i, price: n(i.price), opening: n(i.opening), safety: n(i.safety), reorder: n(i.reorder), reorderQty: n(i.reorderQty), ...o };
    r.end = r.opening + o.in - o.out - o.dmg + o.ret;
    r.status = r.end <= r.safety ? 'red' : r.end <= r.reorder ? 'yellow' : 'green';
    if (c) { r.actual = n(c.actual); r.diff = r.actual - r.end }
    return r;
  });
  snap = { needsSetup: !!d.needsSetup, settings: d.settings || {}, wh: WH, items }; at = Date.now(); return snap;
}

app.post('/api/login', (q, s) => q.body.password === PW ? s.json({ token: sign(Date.now() + 30 * 864e5) }) : s.status(401).json({ error: 'كلمة المرور غير صحيحة' }));
app.use('/api', (q, s, nx) => valid((q.headers.authorization || '').slice(7)) ? nx() : s.status(401).json({ error: 'auth' }));
app.get('/api/data', h(async (q, s) => s.json(await load())));
app.post('/api/movement', h(async (q, s) => {
  const b = q.body, D = await load(), it = D.items.find(i => i.wh === b.wh && String(i.code) === String(b.code)), qty = n(b.qty);
  if (!it) return bad(s, 'الكود غير موجود في هذا المخزن');
  if (qty <= 0) return bad(s, 'الكمية غير صحيحة');
  if (b.type === 'COUNT') { await store.post({ action: 'count', wh: b.wh, code: b.code, actual: qty }); at = 0; return s.json({ ok: 1 }) }
  if (!TYPES.includes(b.type)) return bad(s, 'نوع الحركة غير صحيح');
  if (b.type === 'OUT_SALE' && !b.customer) return bad(s, 'كود العميل مطلوب في المبيعات');
  if (['OUT_SALE', 'RETURN_OUT', 'DAMAGED', 'TRANSFER'].includes(b.type) && it.end < qty) return bad(s, 'الرصيد غير كافٍ (' + it.end + ')');
  if (b.type === 'TRANSFER') {
    if (!WH[b.toWh] || b.toWh === b.wh) return bad(s, 'اختر المخزن المستلم');
    if (!D.items.some(i => i.wh === b.toWh && String(i.code) === String(b.toCode || b.code))) return bad(s, 'الكود غير موجود في المخزن المستلم');
  }
  await store.post({ action: 'movement', wh: b.wh, code: b.code, type: b.type, qty, customer: b.customer || '', note: b.note || '', toWh: b.toWh, toCode: b.toCode || '' });
  at = 0; s.json({ ok: 1 });
}));
app.put('/api/item', h(async (q, s) => { await store.post({ action: 'item', ...q.body }); at = 0; s.json({ ok: 1 }) }));
app.put('/api/settings', h(async (q, s) => { await store.post({ action: 'settings', name: q.body.name, logo: q.body.logo }); at = 0; s.json({ ok: 1 }) }));
app.post('/api/setup', h(async (q, s) => { await store.post({ action: 'setup' }); at = 0; s.json({ ok: 1 }) }));
app.use(express.static(path.join(__dirname, 'public')));

// تم التعديل هنا ليعمل بكفاءة على منصات السحابية مثل Railway
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));