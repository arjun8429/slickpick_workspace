begin;

create function public.admin_visit_history(
  p_search text,
  p_salesperson_id uuid,
  p_offset integer,
  p_limit integer,
  p_visit_date date
)
returns table (
  id uuid,
  user_id uuid,
  visited_at timestamptz,
  visit_date date,
  source text,
  shop_name text,
  shop_address text,
  outcome text,
  follow_up_date date,
  below_min_rate boolean,
  salesperson_name text,
  salesperson_active boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  search_terms text[] := regexp_split_to_array(lower(left(coalesce(p_search, ''), 120)), '[[:space:]]+');
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  ) then
    raise exception 'Only active admins can view team visits.' using errcode = '42501';
  end if;

  return query
    select v.id, v.user_id, v.visited_at, v.visit_date, v.source, v.shop_name::text,
      v.shop_address::text, v.outcome::text, v.follow_up_date, v.below_min_rate,
      nullif(btrim(p.full_name), ''), coalesce(p.is_active and p.role = 'sales_executive', false)
    from public.sales_visit_history v
    left join public.profiles p on p.id = v.user_id
    where v.visited_at <= statement_timestamp()
      and (p_visit_date is null or v.visit_date = p_visit_date)
      and (p_salesperson_id is null or v.user_id = p_salesperson_id)
      and not exists (
        select 1 from unnest(search_terms) as search(term)
        where search.term <> ''
          and strpos(lower(coalesce(v.shop_name, '')), search.term) = 0
          and strpos(lower(coalesce(p.full_name, '')), search.term) = 0
      )
    order by v.visited_at desc, v.id desc, v.source, v.user_id
    limit greatest(1, least(coalesce(p_limit, 21), 51))
    offset greatest(0, coalesce(p_offset, 0));
end;
$$;

-- Preserve the existing RPC for clients that do not send a visit date.
create or replace function public.admin_visit_history(
  p_search text default '',
  p_salesperson_id uuid default null,
  p_offset integer default 0,
  p_limit integer default 21
)
returns table (
  id uuid,
  user_id uuid,
  visited_at timestamptz,
  visit_date date,
  source text,
  shop_name text,
  shop_address text,
  outcome text,
  follow_up_date date,
  below_min_rate boolean,
  salesperson_name text,
  salesperson_active boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from public.admin_visit_history(p_search, p_salesperson_id, p_offset, p_limit, null::date);
$$;

revoke all on function public.admin_visit_history(text, uuid, integer, integer, date) from public, anon, authenticated;
grant execute on function public.admin_visit_history(text, uuid, integer, integer, date) to authenticated;

-- A bill references the immutable, server-priced quote. One order per quote.
create table public.sales_orders (
  quote_id uuid primary key references public.sales_quotes (id) on delete restrict,
  order_number bigint generated always as identity unique,
  created_at timestamptz not null default statement_timestamp(),
  created_by uuid not null
);

alter table public.sales_orders enable row level security;
revoke all on public.sales_orders from public, anon, authenticated;
grant select on public.sales_orders to authenticated;

create policy "Staff read orders for accessible quotes"
on public.sales_orders for select to authenticated
using (
  exists (select 1 from public.sales_quotes q where q.id = sales_orders.quote_id)
);

create function public.convert_sales_quote_to_order(p_quote_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  bill jsonb;
begin
  -- Lock the quote so concurrent requests for it share one order and number.
  perform q.id
  from public.sales_quotes q
  join public.profiles p on p.id = actor
  where q.id = p_quote_id and p.is_active
    and (p.role = 'admin' or (p.role = 'sales_executive' and q.created_by = actor))
  for update of q;

  if not found then
    raise exception 'You do not have access to convert this quotation.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.sales_orders o where o.quote_id = p_quote_id) then
    insert into public.sales_orders (quote_id, created_by) values (p_quote_id, actor);
  end if;

  select jsonb_build_object('quote_id', o.quote_id, 'order_number', o.order_number, 'created_at', o.created_at)
    into strict bill
  from public.sales_orders o
  where o.quote_id = p_quote_id;

  return bill;
end;
$$;

revoke all on function public.convert_sales_quote_to_order(uuid) from public, anon, authenticated;
grant execute on function public.convert_sales_quote_to_order(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
