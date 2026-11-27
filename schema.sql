-- شغّل هذا الملف كاملاً في Supabase > SQL Editor > New query > Run
create table if not exists items(
  wh text not null, code text not null, item text, color text, size text,
  price numeric default 0, opening numeric default 0, safety numeric default 0,
  reorder numeric default 0, reorder_qty numeric default 0,
  primary key (wh, code));
create table if not exists movements(
  id bigint generated always as identity primary key, date timestamptz default now(),
  wh text not null, code text not null, type text not null, qty numeric not null,
  customer text default '', note text default '');
create table if not exists counts(
  id bigint generated always as identity primary key, date timestamptz default now(),
  wh text not null, code text not null, actual numeric not null);
create table if not exists settings(key text primary key, value text);

-- السيرفر وحده يستخدم المفتاح، لذلك تُمنح صلاحية كاملة لدور anon.
-- (للأمان الأفضل استخدم service_role بدلاً من anon وأزل هذه السياسات)
alter table items enable row level security;
alter table movements enable row level security;
alter table counts enable row level security;
alter table settings enable row level security;
do $$ declare t text; begin
  foreach t in array array['items','movements','counts','settings'] loop
    execute format('drop policy if exists "anon_all" on %I', t);
    execute format('create policy "anon_all" on %I for all to anon using (true) with check (true)', t);
  end loop; end $$;
