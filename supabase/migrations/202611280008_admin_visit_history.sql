begin;

-- These read-only functions expose visit summaries and the active roster only
-- after checking the caller's current profile. Existing table policies stay in place.
create function public.admin_visit_salespeople()
returns table (id uuid, full_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  ) then
    raise exception 'Only active admins can view the visit roster.' using errcode = '42501';
  end if;

  return query
    select p.id, p.full_name::text from public.profiles p
    where p.is_active and p.role = 'sales_executive'
    order by lower(p.full_name), p.id;
end;
$$;

create function public.admin_visit_history(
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

revoke all on function public.admin_visit_salespeople() from public, anon, authenticated;
revoke all on function public.admin_visit_history(text, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_visit_salespeople() to authenticated;
grant execute on function public.admin_visit_history(text, uuid, integer, integer) to authenticated;

notify pgrst, 'reload schema';

commit;
