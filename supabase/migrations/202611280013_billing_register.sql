begin;

-- Read the existing bills through the same row-level policies as their quotations.
create function public.billing_history(
  p_search text default '',
  p_salesperson_id uuid default null,
  p_bill_date date default null,
  p_offset integer default 0,
  p_limit integer default 21
)
returns table (
  quote_id uuid,
  order_number bigint,
  created_at timestamptz,
  customer_name text,
  salesperson text,
  converted_by_admin boolean,
  total numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select o.quote_id, o.order_number, o.created_at, q.customer_name, q.salesperson,
    o.created_by <> q.created_by, q.total
  from public.sales_orders o
  join public.sales_quotes q on q.id = o.quote_id
  where (p_salesperson_id is null or q.created_by = p_salesperson_id)
    and (p_bill_date is null or o.created_at >= (p_bill_date::timestamp at time zone 'Asia/Kolkata')
      and o.created_at < ((p_bill_date + 1)::timestamp at time zone 'Asia/Kolkata'))
    and not exists (
      select 1 from regexp_split_to_table(lower(left(coalesce(p_search, ''), 120)), '[[:space:]]+') as search(term)
      where search.term <> '' and strpos(lower(concat_ws(' ', q.customer_name, q.salesperson,
        'SP-O-' || lpad(o.order_number::text, greatest(6, length(o.order_number::text)), '0'),
        'SP-Q-' || lpad(q.quote_number::text, greatest(6, length(q.quote_number::text)), '0'))), search.term) = 0
    )
  order by o.created_at desc, o.order_number desc
  limit greatest(1, least(coalesce(p_limit, 21), 51))
  offset greatest(0, coalesce(p_offset, 0));
$$;

-- Keep former salespeople available as long as they have bills in the register.
create function public.billing_salespeople()
returns table (id uuid, full_name text)
language sql
stable
security invoker
set search_path = ''
as $$
  select roster.id, roster.full_name
  from (
    select distinct on (q.created_by) q.created_by as id, q.salesperson as full_name
    from public.sales_orders o
    join public.sales_quotes q on q.id = o.quote_id
    order by q.created_by, q.quote_number desc
  ) roster
  order by lower(roster.full_name), roster.id;
$$;

create index if not exists sales_orders_issued_idx on public.sales_orders (created_at desc, order_number desc);

revoke all on function public.billing_history(text, uuid, date, integer, integer) from public, anon, authenticated;
revoke all on function public.billing_salespeople() from public, anon, authenticated;
grant execute on function public.billing_history(text, uuid, date, integer, integer) to authenticated;
grant execute on function public.billing_salespeople() to authenticated;

notify pgrst, 'reload schema';

commit;
