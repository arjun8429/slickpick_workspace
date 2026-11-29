begin;

-- The existing fields remain available on previously saved visits.
alter table public.sales_visit_logs
  alter column requirement drop not null,
  alter column quote_shared drop not null,
  alter column remarks drop not null,
  add column if not exists outlet_id uuid,
  add column if not exists first_outlet_visit boolean,
  add column if not exists visit_type text,
  add column if not exists owner_contact text,
  add column if not exists mobile text,
  add column if not exists shop_category text,
  add column if not exists market_locality text,
  add column if not exists town_city text,
  add column if not exists district text,
  add column if not exists gps_lat double precision,
  add column if not exists gps_lng double precision,
  add column if not exists gps_accuracy_m double precision,
  add column if not exists selling_makhana text,
  add column if not exists monthly_makhana_sales text,
  add column if not exists interested_packet_sizes text[],
  add column if not exists visit_outcome text,
  add column if not exists no_order_reason text;

alter table public.sales_visit_logs
  drop constraint if exists sales_visit_logs_structured_form,
  add constraint sales_visit_logs_structured_form check (
    visit_type is null or (
      visit_type in ('New outlet', 'Follow-up', 'Existing customer')
      and outlet_id is not null
      and first_outlet_visit is not null
      and (not first_outlet_visit or (outlet_id = id and photo_path is not null))
      and (photo_path is null or first_outlet_visit or requirement is not null or quote_shared is not null)
      and coalesce(char_length(btrim(owner_contact)), 0) between 1 and 120
      and (mobile is null or mobile ~ '^[0-9]{10}$')
      and coalesce(shop_category, '') in ('Kirana store', 'General store', 'Supermarket', 'Dry fruit shop', 'Wholesaler', 'Distributor', 'Other')
      and coalesce(char_length(btrim(market_locality)), 0) between 1 and 180
      and coalesce(char_length(btrim(town_city)), 0) between 1 and 120
      and coalesce(char_length(btrim(district)), 0) between 1 and 120
      and (
        (gps_lat is null and gps_lng is null and gps_accuracy_m is null)
        or (
          gps_lat is not null and gps_lat between -90 and 90
          and gps_lng is not null and gps_lng between -180 and 180
          and gps_accuracy_m is not null and gps_accuracy_m >= 0 and gps_accuracy_m < 'Infinity'::double precision
        )
      )
      and coalesce(selling_makhana, '') in ('Branded', 'Loose', 'Both', 'Not selling')
      and (monthly_makhana_sales is null or monthly_makhana_sales in ('Below 5 kg', '5–10 kg', '10–25 kg', '25–50 kg', 'Above 50 kg', 'Not known'))
      and coalesce(visit_outcome, '') in ('Order received', 'Interested', 'Sample requested', 'Sample provided', 'Not interested', 'Owner unavailable', 'Shop closed')
      and interested_packet_sizes is not null
      and array_position(interested_packet_sizes, null) is null
      and interested_packet_sizes <@ array['100 g', '200 g', '250 g', 'Not decided']
      and (not ('Not decided' = any(interested_packet_sizes)) or cardinality(interested_packet_sizes) = 1)
      and (
        case when visit_outcome in ('Order received', 'Interested', 'Sample requested', 'Sample provided')
          then cardinality(interested_packet_sizes) between 1 and 3
          else cardinality(interested_packet_sizes) = 0
        end
      )
      and (
        case when visit_outcome in ('Interested', 'Sample requested', 'Sample provided', 'Not interested')
          then coalesce(no_order_reason, '') in (
            'Price too high', 'Low retailer margin', 'Existing supplier', 'Low demand', 'Credit required',
            'Quality concern', 'New brand', 'Existing stock available', 'Needs time', 'Other'
          )
          else no_order_reason is null
        end
      )
      and (
        case when visit_outcome in ('Interested', 'Sample requested', 'Sample provided', 'Owner unavailable', 'Shop closed')
          then follow_up_date is not null
          else follow_up_date is null
        end
      )
    )
  );

grant insert (
  outlet_id, first_outlet_visit, visit_type, owner_contact, mobile, shop_category, market_locality, town_city, district,
  gps_lat, gps_lng, gps_accuracy_m, selling_makhana, monthly_makhana_sales, interested_packet_sizes, visit_outcome, no_order_reason
) on public.sales_visit_logs to authenticated;
grant update (
  outlet_id, first_outlet_visit, visit_type, owner_contact, mobile, shop_category, market_locality, town_city, district,
  selling_makhana, monthly_makhana_sales, interested_packet_sizes, visit_outcome, no_order_reason
) on public.sales_visit_logs to authenticated;

create or replace view public.sales_visit_history with (security_invoker = true) as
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
  log.visit_outcome, log.follow_up_date, false
from public.sales_visit_logs as log;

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
order by log.user_id, coalesce(log.outlet_id, log.id), log.visited_at desc, log.id desc;

revoke all on public.sales_visit_outlets from public, anon, authenticated;
grant select on public.sales_visit_outlets to authenticated;

notify pgrst, 'reload schema';

commit;
