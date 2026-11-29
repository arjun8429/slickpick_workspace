begin;

create table public.sales_visit_logs (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users(id),
  visited_at timestamptz not null default now(),
  visit_date date generated always as ((visited_at at time zone 'Asia/Kolkata')::date) stored,
  shop_name text not null check (char_length(btrim(shop_name)) between 1 and 120),
  shop_address text not null check (char_length(btrim(shop_address)) between 1 and 500),
  requirement text not null check (char_length(btrim(requirement)) between 1 and 2000),
  quote_shared text not null check (char_length(btrim(quote_shared)) between 1 and 2000),
  follow_up_date date,
  remarks text not null check (char_length(btrim(remarks)) between 1 and 2000),
  photo_path text,
  primary key (user_id, id),
  check (
    photo_path is null or (
      split_part(photo_path, '/', 1) = user_id::text
      and split_part(photo_path, '/', 2) = id::text
      and split_part(photo_path, '/', 3) ~ '^[a-f0-9-]{36}\.jpg$'
      and split_part(photo_path, '/', 4) = ''
      and char_length(photo_path) = 114
    )
  )
);

create index sales_visit_logs_user_time_idx on public.sales_visit_logs (user_id, visited_at desc, id);
create index sales_visit_logs_date_idx on public.sales_visit_logs (visit_date);

alter table public.sales_visit_logs enable row level security;
revoke all on public.sales_visit_logs from public, anon, authenticated;
grant select on public.sales_visit_logs to authenticated;
grant insert (
  id, shop_name, shop_address, requirement, quote_shared, follow_up_date, remarks, photo_path
) on public.sales_visit_logs to authenticated;

create policy "Active users can read permitted sales visit logs"
on public.sales_visit_logs for select to authenticated
using (
  exists (
    select 1 from public.profiles as profile
    where profile.id = (select auth.uid()) and profile.is_active
      and (profile.role = 'admin' or (profile.role = 'sales_executive' and user_id = profile.id))
  )
);

create policy "Active sales executives can log their own visits"
on public.sales_visit_logs for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles as profile
    where profile.id = (select auth.uid()) and profile.is_active and profile.role = 'sales_executive'
  )
);

create view public.sales_visit_history with (security_invoker = true) as
select
  visit.id, visit.user_id, visit.visited_at, visit.visit_date,
  'legacy'::text as source,
  shop.name as shop_name, shop.area as shop_address,
  visit.outcome::text as outcome, visit.next_followup_date as follow_up_date,
  exists (
    select 1 from public.visit_items as item
    where item.visit_id = visit.id and item.below_min_rate
  ) as below_min_rate
from public.visits as visit
left join public.shops as shop on shop.id = visit.shop_id
union all
select
  log.id, log.user_id, log.visited_at, log.visit_date,
  'log'::text, log.shop_name, log.shop_address,
  null::text, log.follow_up_date, false
from public.sales_visit_logs as log;

revoke all on public.sales_visit_history from public, anon, authenticated;
grant select on public.sales_visit_history to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sales-visit-photos', 'sales-visit-photos', false, 1048576, array['image/jpeg']);

create policy "Active sales executives can upload their visit photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'sales-visit-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles as profile
    where profile.id = (select auth.uid()) and profile.is_active and profile.role = 'sales_executive'
  )
);

create policy "Authorized users can read attached visit photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'sales-visit-photos'
  and exists (
    select 1 from public.sales_visit_logs as log
    where log.photo_path = name
  )
);

commit;
