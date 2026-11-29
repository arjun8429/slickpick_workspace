begin;

-- Repair the column grants on projects where the structured form was enabled
-- without all of the edit permissions.
grant update (
  shop_name, shop_address, owner_contact, mobile, shop_category, market_locality,
  town_city, district, outlet_id, first_outlet_visit, visit_type, selling_makhana,
  monthly_makhana_sales, visit_outcome, interested_packet_sizes, no_order_reason,
  follow_up_date, remarks, photo_path
) on public.sales_visit_logs to authenticated;

-- Migration 005 installs the loose-order column and its validation rules.
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.sales_visit_logs'::regclass
      and attname = 'loose_order_kg' and not attisdropped
  ) then
    grant update (loose_order_kg) on public.sales_visit_logs to authenticated;
  end if;
end;
$$;

alter table public.sales_visit_logs enable row level security;

drop policy if exists "Active sales executives can edit their own visit logs" on public.sales_visit_logs;
create policy "Active sales executives can edit their own visit logs"
on public.sales_visit_logs for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role = 'sales_executive'
  )
)
with check (user_id = (select auth.uid()));

-- Keep the latest outlet details available to subsequent visits and quotes,
-- even when an older visit was the one edited. Other visits keep their history.
alter table public.sales_visit_logs
  add column if not exists outlet_details_updated_at timestamptz;

create or replace function public.mark_visit_outlet_details_edited()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.outlet_details_updated_at := statement_timestamp();
  return new;
end;
$$;

revoke all on function public.mark_visit_outlet_details_edited() from public, anon, authenticated;

drop trigger if exists mark_visit_outlet_details_edited on public.sales_visit_logs;
create trigger mark_visit_outlet_details_edited
before update on public.sales_visit_logs
for each row
when (
  (old.shop_name, old.shop_address, old.owner_contact, old.mobile, old.shop_category,
    old.market_locality, old.town_city, old.district)
  is distinct from
  (new.shop_name, new.shop_address, new.owner_contact, new.mobile, new.shop_category,
    new.market_locality, new.town_city, new.district)
)
execute function public.mark_visit_outlet_details_edited();

create or replace view public.sales_visit_outlets with (security_invoker = true) as
select distinct on (log.user_id, coalesce(log.outlet_id, log.id))
  log.user_id,
  coalesce(log.outlet_id, log.id) as outlet_id,
  log.shop_name,
  log.owner_contact,
  log.mobile,
  log.shop_category,
  coalesce(log.market_locality, left(log.shop_address, 180)) as market_locality,
  log.town_city,
  log.district
from public.sales_visit_logs as log
order by log.user_id, coalesce(log.outlet_id, log.id),
  coalesce(log.outlet_details_updated_at, log.visited_at) desc, log.visited_at desc, log.id desc;

revoke all on public.sales_visit_outlets from public, anon, authenticated;
grant select on public.sales_visit_outlets to authenticated;

notify pgrst, 'reload schema';

commit;
