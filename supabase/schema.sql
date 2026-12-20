-- دفتر ورشة الطباعة — إعداد قاعدة البيانات
-- الصق الملف ده كله في Supabase → SQL Editor → New query → Run. آمن لو اتشغل أكتر من مرة.

-- 1) جدول واحد لكل البيانات (فواتير، بكرات، طباعات، إعدادات)
create table if not exists public.items (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  kind       text not null check (kind in ('expenses','spools','jobs','prefs')),
  data       jsonb not null default '{}'::jsonb,
  deleted    boolean not null default false,
  server_at  timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists items_sync_idx on public.items (user_id, server_at);

-- server_at بيتحدث مع كل تعديل؛ التطبيق بيسحب بيه "اللي اتغير من آخر مرة"
create or replace function public.items_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.server_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before insert or update on public.items
  for each row execute function public.items_touch();

-- 2) الأمان: كل مستخدم يشوف ويعدّل بياناته هو بس
alter table public.items enable row level security;
drop policy if exists "own rows select" on public.items;
drop policy if exists "own rows insert" on public.items;
drop policy if exists "own rows update" on public.items;
drop policy if exists "own rows delete" on public.items;
create policy "own rows select" on public.items for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows insert" on public.items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows update" on public.items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows delete" on public.items for delete to authenticated using ((select auth.uid()) = user_id);

-- صلاحية الوصول من التطبيق (المشاريع الجديدة مش بتديها لوحدها)؛ الأمان الفعلي من قواعد RLS اللي فوق
revoke all on public.items from anon;
grant select, insert, update, delete on public.items to authenticated;

-- 3) مزامنة لحظية بين الأجهزة
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- 4) جداول عرض جاهزة للتقارير (تشوفها في Table Editor أو تعمل عليها استعلامات)
create or replace view public.expenses_v with (security_invoker = true) as
  select id, (data->>'date')::date as date, data->>'vendor' as vendor, data->>'category' as category,
         (data->>'amount')::numeric as amount, data->>'invNo' as invoice_no, data->>'pay' as payment,
         data->>'notes' as notes, data->>'receiptPath' as receipt_path, server_at
  from public.items where kind = 'expenses' and not deleted;

create or replace view public.spools_v with (security_invoker = true) as
  select id, data->>'brand' as brand, data->>'material' as material, data->>'color' as color,
         (data->>'totalG')::numeric as total_g, (data->>'remainingG')::numeric as remaining_g,
         (data->>'price')::numeric as price, data->>'slot' as slot, server_at
  from public.items where kind = 'spools' and not deleted;

create or replace view public.jobs_v with (security_invoker = true) as
  select id, (data->>'date')::date as date, data->>'name' as name, data->>'client' as client,
         data->>'spoolLabel' as filament, (data->>'grams')::numeric as grams, (data->>'hours')::numeric as hours,
         (data->>'cost')::numeric as cost, (data->>'sale')::numeric as sale, data->>'status' as status, server_at
  from public.items where kind = 'jobs' and not deleted;

revoke all on public.expenses_v, public.spools_v, public.jobs_v from anon;
grant select on public.expenses_v, public.spools_v, public.jobs_v to authenticated;

-- 5) تخزين صور الفواتير (خاص، كل مستخدم في فولدر باسمه)
insert into storage.buckets (id, name, public, file_size_limit)
values ('receipts', 'receipts', false, 10485760)
on conflict (id) do nothing;

drop policy if exists "receipts own read" on storage.objects;
drop policy if exists "receipts own insert" on storage.objects;
drop policy if exists "receipts own update" on storage.objects;
drop policy if exists "receipts own delete" on storage.objects;
create policy "receipts own read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipts own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipts own update" on storage.objects for update to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipts own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 6) لينك المزامنة مع Google Sheets / Excel (توكن سري لكل مستخدم)
create table if not exists public.feed_tokens (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token   text not null unique,
  created_at timestamptz not null default now()
);
alter table public.feed_tokens enable row level security;
drop policy if exists "own token" on public.feed_tokens;
create policy "own token" on public.feed_tokens for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.feed_tokens from anon;
grant select, insert, update, delete on public.feed_tokens to authenticated;
