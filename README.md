# نظام إدارة المخازن — Node.js + Supabase

1. supabase.com → New project. من Project Settings > API انسخ **Project URL** و **anon key**.
2. SQL Editor → الصق محتوى `schema.sql` → Run (ينشئ الجداول والصلاحيات).
3. `npm install` ثم انسخ `.env.example` إلى `.env` واملأه ثم `npm run dev`.
4. افتح الموقع → سجّل الدخول → **تهيئة النظام** (يستورد 181 صنف قميص).
5. GitHub → Render: New > Web Service → أضف المتغيرات الثلاثة (SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_PASSWORD) → Deploy.

- الجداول: items (أصناف كل المخازن بعمود wh)، movements، counts، settings. تقدر تعدلها من Supabase Table Editor.
- لإضافة أصناف لمخزن آخر: أدخل صفوفاً في items بنفس wh (MAIN, SHIRT, SUIT, JACKET, PANTS, ACC, SHOES).
- مفتاح anon يُستخدم من السيرفر فقط ولا تضعه في الواجهة؛ السياسات تمنحه صلاحية كاملة، فالأفضل لاحقاً استخدام service_role.
- رصيد آخر المدة = أول + وارد − منصرف − تالف + مرتجع عميل (يُحسب في السيرفر).
