begin;

-- Set GST for each quoting product in Admin → Quote Register → Product GST.
-- A missing row means GST has not been configured. Zero is an explicit rate.
create table public.quote_product_gst (
  product_id uuid primary key references public.products(id) on delete cascade,
  gst_rate numeric(5,2) not null check (gst_rate between 0 and 100)
);

create table public.sales_quotes (
  id uuid primary key,
  quote_number bigint generated always as identity unique,
  created_by uuid not null,
  salesperson text not null,
  created_at timestamptz not null default statement_timestamp(),
  valid_until date not null,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 120),
  contact_person text check (char_length(contact_person) <= 120),
  mobile text not null check (mobile ~ '^[0-9]{10}$'),
  customer_type text not null check (customer_type in ('Retailer', 'Wholesaler', 'Distributor', 'Other')),
  area text check (char_length(area) <= 180),
  gstin text check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$'),
  payment_terms text not null check (payment_terms in ('Advance', 'On delivery', '7 days credit', '15 days credit', '30 days credit')),
  remarks text check (char_length(remarks) <= 1000),
  items jsonb not null,
  subtotal numeric(16,2) not null,
  discount numeric(16,2) not null,
  delivery numeric(16,2) not null,
  gst numeric(16,2) not null,
  total numeric(16,2) generated always as (subtotal - discount + delivery + gst) stored,
  search_name text generated always as (customer_name || ' ' || salesperson) stored
);

create index sales_quotes_owner_number_idx on public.sales_quotes (created_by, quote_number desc);
alter table public.quote_product_gst enable row level security;
alter table public.sales_quotes enable row level security;
revoke all on public.quote_product_gst, public.sales_quotes from public, anon, authenticated;
grant select on public.quote_product_gst, public.sales_quotes to authenticated;
grant insert, update on public.quote_product_gst to authenticated;

create policy "Active staff read product GST"
on public.quote_product_gst for select to authenticated
using (exists (
  select 1 from public.profiles p where p.id = (select auth.uid())
    and p.is_active and p.role in ('admin', 'sales_executive')
));

create policy "Active admins add product GST"
on public.quote_product_gst for insert to authenticated
with check (exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
));

create policy "Active admins edit product GST"
on public.quote_product_gst for update to authenticated
using (exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
));

create policy "Active admins read all quotes and sales read their own"
on public.sales_quotes for select to authenticated
using (exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active
    and (p.role = 'admin' or (p.role = 'sales_executive' and sales_quotes.created_by = p.id))
));

-- Only this function creates a quote. Customer and catalogue values are
-- snapshotted so later changes do not alter an issued quote.
create function public.generate_sales_quote(p_id uuid, p_customer jsonb, p_terms jsonb, p_items jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_salesperson text;
  v_type text := p_customer->>'type';
  v_valid_days integer := (p_terms->>'valid_days')::integer;
  v_delivery numeric := (p_terms->>'delivery')::numeric;
  v_input record;
  v_product record;
  v_expected_count bigint;
  v_items jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_gst numeric := 0;
  v_gross numeric;
  v_line_discount numeric;
  v_line_gst numeric;
begin
  select p.full_name into v_salesperson from public.profiles p
    where p.id = v_user and p.is_active and p.role = 'sales_executive';
  if not found then
    raise exception 'Only active sales executives can generate quotes.' using errcode = '42501';
  end if;
  if exists (select 1 from public.sales_quotes q where q.id = p_id and q.created_by = v_user) then
    return p_id;
  end if;

  if p_id is null or v_type is null or v_type not in ('Retailer', 'Wholesaler', 'Distributor', 'Other')
    or v_valid_days is null or v_valid_days not in (3, 7, 15, 30)
    or v_delivery is null or not (v_delivery between 0 and 1000000) or v_delivery <> round(v_delivery, 2)
    or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Check the quote customer, products and commercial terms.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'Choose 1 to 20 distinct products.' using errcode = '22023';
  end if;
  select count(distinct (item->>'product_id')::uuid) into v_expected_count from jsonb_array_elements(p_items) item;
  if v_expected_count <> jsonb_array_length(p_items) then
    raise exception 'Choose each product once.' using errcode = '22023';
  end if;

  -- A single catalogue read gives every item in the quote a consistent snapshot.
  for v_input in
    select item.product_id, item.quantity, item.discount_pct, item.expected_rate, item.expected_gst,
      product.id as matched_id, product.sku, product.name, product.unit, product.pack_size_g,
      product.min_rate, round((case when v_type in ('Wholesaler', 'Distributor')
        then product.distributor_rate else product.retailer_rate end)::numeric, 2) as rate,
      config.gst_rate
    from rows from (jsonb_to_recordset(p_items) as (
      product_id uuid, quantity numeric, discount_pct numeric, expected_rate numeric, expected_gst numeric
    )) with ordinality as item(product_id, quantity, discount_pct, expected_rate, expected_gst, position)
    left join public.products product on product.id = item.product_id and product.is_active
    left join public.quote_product_gst config on config.product_id = product.id
    order by item.position
  loop
    if v_input.matched_id is null or v_input.gst_rate is null
      or v_input.rate is distinct from v_input.expected_rate
      or v_input.gst_rate is distinct from v_input.expected_gst then
      raise exception 'Product pricing or GST changed. Review the current catalogue.' using errcode = '22023';
    end if;
    if v_input.quantity is null or not (v_input.quantity between 0.01 and 100000)
      or v_input.quantity <> round(v_input.quantity, 2)
      or (v_input.unit::text = 'pack' and v_input.quantity <> trunc(v_input.quantity))
      or v_input.discount_pct is null or not (v_input.discount_pct between 0 and 100)
      or v_input.discount_pct <> round(v_input.discount_pct, 2)
      or not (v_input.rate between 0.01 and 1000000)
      or v_input.rate * (1 - v_input.discount_pct / 100) < v_input.min_rate then
      raise exception 'Check the quantity and discount. The discounted rate must meet the catalogue minimum.'
        using errcode = '22023';
    end if;

    v_gross := round(v_input.quantity * v_input.rate, 2);
    v_line_discount := round(v_gross * v_input.discount_pct / 100, 2);
    v_line_gst := round((v_gross - v_line_discount) * v_input.gst_rate / 100, 2);
    v_subtotal := v_subtotal + v_gross;
    v_discount := v_discount + v_line_discount;
    v_gst := v_gst + v_line_gst;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'product_id', v_input.product_id, 'sku', v_input.sku, 'name', v_input.name,
      'unit', v_input.unit, 'pack_size_g', v_input.pack_size_g,
      'quantity', v_input.quantity, 'rate', v_input.rate, 'discount_pct', v_input.discount_pct,
      'gst_rate', v_input.gst_rate, 'net', v_gross - v_line_discount
    ));
  end loop;

  insert into public.sales_quotes (
    id, created_by, salesperson, valid_until, customer_name, contact_person, mobile, customer_type,
    area, gstin, payment_terms, remarks, items, subtotal, discount, delivery, gst
  ) values (
    p_id, v_user, v_salesperson, (statement_timestamp() at time zone 'Asia/Kolkata')::date + v_valid_days,
    btrim(p_customer->>'name'), nullif(btrim(p_customer->>'contact'), ''), btrim(p_customer->>'mobile'),
    v_type, nullif(btrim(p_customer->>'area'), ''), nullif(upper(btrim(p_customer->>'gstin')), ''),
    p_terms->>'payment', nullif(btrim(p_terms->>'remarks'), ''), v_items, v_subtotal, v_discount, v_delivery, v_gst
  ) on conflict (id) do nothing;

  if not exists (select 1 from public.sales_quotes q where q.id = p_id and q.created_by = v_user) then
    raise exception 'Could not assign a quote ID.' using errcode = '22023';
  end if;
  return p_id;
end;
$$;

revoke all on function public.generate_sales_quote(uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.generate_sales_quote(uuid, jsonb, jsonb, jsonb) to authenticated;
notify pgrst, 'reload schema';

commit;
