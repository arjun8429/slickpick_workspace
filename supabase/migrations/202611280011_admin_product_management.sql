begin;

create policy "Active admins can inspect all catalogue products"
on public.products for select to authenticated
using (exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
));

create policy "Active admins can inspect all catalogue stock"
on public.stock for select to authenticated
using (exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
));

create function public.admin_save_catalogue_stock(p_product_id uuid, p_quantity numeric, p_low_stock_level numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if not exists (
    select 1 from public.profiles p where p.id = caller and p.is_active and p.role = 'admin'
  ) then
    raise exception 'Only active admins can manage catalogue stock.' using errcode = '42501';
  end if;

  if p_quantity is null or p_low_stock_level is null
    or not (p_quantity >= 0 and p_quantity < 'Infinity'::numeric and p_quantity = round(p_quantity, 2))
    or not (p_low_stock_level >= 0 and p_low_stock_level < 'Infinity'::numeric and p_low_stock_level = round(p_low_stock_level, 2)) then
    raise exception 'Enter non-negative stock quantities with up to two decimal places.' using errcode = '22023';
  end if;

  perform 1 from public.products where id = p_product_id for key share;
  if not found then raise exception 'Product no longer exists.' using errcode = 'P0002'; end if;

  insert into public.stock (product_id, quantity, low_stock_level, updated_at, updated_by)
  values (p_product_id, p_quantity, p_low_stock_level, statement_timestamp(), caller)
  on conflict (product_id) do update
    set quantity = excluded.quantity, low_stock_level = excluded.low_stock_level,
        updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end;
$$;

create function public.admin_save_catalogue_product(
  p_product_id uuid, p_product jsonb, p_quantity numeric, p_low_stock_level numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  input public.products%rowtype;
  saved_id uuid;
begin
  if not exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  ) then
    raise exception 'Only active admins can manage products.' using errcode = '42501';
  end if;

  input := jsonb_populate_record(null::public.products, p_product);
  input.sku := btrim(input.sku);
  input.name := btrim(input.name);
  input.description := nullif(btrim(input.description), '');

  if input.sku is null or input.sku = '' or input.name is null or input.name = ''
    or input.unit is null or input.unit::text not in ('pack', 'kg')
    or (input.unit::text = 'pack' and (input.pack_size_g is null or input.pack_size_g <= 0))
    or input.is_active is null or input.sort_order is null or input.sort_order < 0 then
    raise exception 'Check the SKU, product name, unit and pack size.' using errcode = '22023';
  end if;
  if input.mrp is null or input.retailer_rate is null or input.distributor_rate is null or input.min_rate is null
    or not (input.min_rate >= 0 and input.min_rate <= least(input.retailer_rate, input.distributor_rate)
      and greatest(input.retailer_rate, input.distributor_rate) <= input.mrp and input.mrp < 'Infinity'::numeric) then
    raise exception 'Check rate order: minimum ≤ retailer/distributor ≤ MRP.' using errcode = '22023';
  end if;
  if input.unit::text = 'kg' then input.pack_size_g := null; end if;

  if p_product_id is null then
    insert into public.products (sku, name, unit, pack_size_g, mrp, retailer_rate, distributor_rate, min_rate, description, is_active, sort_order)
    values (input.sku, input.name, input.unit, input.pack_size_g, input.mrp, input.retailer_rate, input.distributor_rate,
      input.min_rate, input.description, input.is_active, input.sort_order)
    returning id into saved_id;
  else
    update public.products set sku = input.sku, name = input.name, unit = input.unit, pack_size_g = input.pack_size_g,
      mrp = input.mrp, retailer_rate = input.retailer_rate, distributor_rate = input.distributor_rate, min_rate = input.min_rate,
      description = input.description, is_active = input.is_active, sort_order = input.sort_order,
      updated_at = statement_timestamp()
    where id = p_product_id returning id into saved_id;
    if not found then raise exception 'Product no longer exists.' using errcode = 'P0002'; end if;
  end if;

  if p_product_id is null or p_quantity is not null or p_low_stock_level is not null then
    perform public.admin_save_catalogue_stock(saved_id, p_quantity, p_low_stock_level);
  end if;
  return saved_id;
end;
$$;

create function public.admin_delete_catalogue_product(p_product_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  has_history boolean;
begin
  if not exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  ) then
    raise exception 'Only active admins can delete products.' using errcode = '42501';
  end if;

  perform 1 from public.products where id = p_product_id for update;
  if not found then return 'deleted'; end if;

  has_history := exists (select 1 from public.visit_items where product_id = p_product_id);
  if not has_history and to_regclass('public.sales_quotes') is not null then
    execute 'select exists (select 1 from public.sales_quotes where items @> $1)'
      into has_history using jsonb_build_array(jsonb_build_object('product_id', p_product_id));
  end if;

  -- Preserve other dependent records if this project has additional cascading
  -- relationships. Only the stock row and product GST setting are disposable.
  if not has_history then
    has_history := exists (
      select 1 from pg_catalog.pg_constraint c
      where c.contype = 'f' and c.confrelid in ('public.products'::regclass, 'public.stock'::regclass)
        and c.confdeltype in ('c', 'n', 'd')
        and not (c.confrelid = 'public.products'::regclass
          and (c.conrelid in ('public.stock'::regclass, 'public.visit_items'::regclass)
            or c.conrelid = coalesce(to_regclass('public.quote_product_gst'), 0::oid)))
    );
  end if;

  if not has_history then
    begin
      delete from public.stock where product_id = p_product_id;
      delete from public.products where id = p_product_id;
      return 'deleted';
    exception when foreign_key_violation then
      -- Roll back both deletes if a relationship requires the product or stock.
      null;
    end;
  end if;

  update public.products set is_active = false, updated_at = statement_timestamp() where id = p_product_id;
  return 'archived';
end;
$$;

revoke all on function public.admin_save_catalogue_stock(uuid, numeric, numeric) from public, anon, authenticated;
revoke all on function public.admin_save_catalogue_product(uuid, jsonb, numeric, numeric) from public, anon, authenticated;
revoke all on function public.admin_delete_catalogue_product(uuid) from public, anon, authenticated;
grant execute on function public.admin_save_catalogue_stock(uuid, numeric, numeric) to authenticated;
grant execute on function public.admin_save_catalogue_product(uuid, jsonb, numeric, numeric) to authenticated;
grant execute on function public.admin_delete_catalogue_product(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
