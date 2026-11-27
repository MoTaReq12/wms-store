// الاتصال المباشر بقاعدة بيانات Supabase (PostgreSQL) مع دعم الـ WebSocket لبيئة التشغيل السحابية
const { createClient } = require('@supabase/supabase-js');
const WebSocket = require('ws');
const { SUPABASE_URL: url, SUPABASE_ANON_KEY: key } = process.env;

if (!url || !key) {
  console.error('SUPABASE_URL و SUPABASE_ANON_KEY مطلوبان في .env');
  process.exit(1);
}

const db = createClient(url, key, {
  auth: { persistSession: false },
  realtime: { transport: WebSocket }
});

const ok = ({ data, error }) => {
  if (error) throw new Error(/does not exist|schema cache/.test(error.message) ? 'الجداول غير موجودة — شغّل schema.sql في Supabase SQL Editor' : error.message);
  return data;
};

async function all(t, order) { // يتجاوز حد 1000 صف
  let out = [], i = 0;
  for (;;) {
    let q = db.from(t).select('*');
    order.forEach(c => q = q.order(c));
    const d = ok(await q.range(i, i + 999));
    out = out.concat(d);
    if (d.length < 1000) return out;
    i += 1000;
  }
}

const num = x => Number(x) || 0;

// جلب الأصناف والحركات والجرد والإعدادات
exports.data = async () => {
  const [I, M, C, S] = await Promise.all([all('items', ['wh', 'code']), all('movements', ['id']), all('counts', ['id']), all('settings', ['key'])]);
  return {
    needsSetup: !I.length,
    settings: Object.fromEntries(S.map(s => [s.key, s.value])),
    items: I.map(({ reorder_qty, ...r }) => ({ ...r, reorderQty: reorder_qty })),
    movements: M, counts: C
  };
};

exports.post = async b => {
  if (b.action === 'movement') { // إضافة حركة (التحويل = صرف + إضافة في عملية واحدة)
    const row = (wh, code, type, note) => ({ wh, code: String(code), type, qty: num(b.qty), customer: b.customer || '', note: note || b.note || '' });
    ok(await db.from('movements').insert(b.type === 'TRANSFER'
      ? [row(b.wh, b.code, 'OUT_TRANSFER', 'تحويل إلى ' + b.toWh), row(b.toWh, b.toCode || b.code, 'IN_TRANSFER', 'تحويل من ' + b.wh)]
      : [row(b.wh, b.code, b.type)]));
  } else if (b.action === 'count') { // جرد فعلي
    ok(await db.from('counts').insert({ wh: b.wh, code: String(b.code), actual: num(b.actual) }));
  } else if (b.action === 'item') { // تعديل الحدود والسعر
    const p = {}, m = { price: 'price', safety: 'safety', reorder: 'reorder', reorderQty: 'reorder_qty' };
    for (const k in m) if (b[k] !== '' && b[k] != null) p[m[k]] = num(b[k]);
    if (Object.keys(p).length) ok(await db.from('items').update(p).eq('wh', b.wh).eq('code', String(b.code)));
  } else if (b.action === 'settings') {
    const rows = ['name', 'logo'].filter(k => b[k] != null).map(k => ({ key: k, value: b[k] }));
    if (rows.length) ok(await db.from('settings').upsert(rows, { onConflict: 'key' }));
  } else if (b.action === 'setup') { // استيراد أصناف القميص (181) عند أول مرة
    const { count } = await db.from('items').select('*', { count: 'exact', head: true }).eq('wh', 'SHIRT');
    if (!count) { const s = require('./seed.json'); for (let i = 0; i < s.length; i += 100) ok(await db.from('items').insert(s.slice(i, i + 100))) }
    ok(await db.from('settings').upsert({ key: 'name', value: 'اسم المحل' }, { onConflict: 'key', ignoreDuplicates: true }));
  } else throw new Error('unknown action');
  return { ok: true };
};