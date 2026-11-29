begin;

create table public.visit_admin_notes (
  id uuid primary key,
  visit_source text not null check (visit_source in ('log', 'legacy')),
  visit_id uuid not null,
  visit_user_id uuid not null,
  kind text not null check (kind in ('ticket', 'follow_up')),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  created_by uuid not null,
  author_name text not null,
  created_at timestamptz not null default statement_timestamp(),
  log_visit_id uuid generated always as (case when visit_source = 'log' then visit_id end) stored,
  legacy_visit_id uuid generated always as (case when visit_source = 'legacy' then visit_id end) stored,
  foreign key (visit_user_id, log_visit_id) references public.sales_visit_logs(user_id, id) on delete cascade,
  foreign key (legacy_visit_id) references public.visits(id) on delete cascade
);

create index visit_admin_notes_visit_idx on public.visit_admin_notes (visit_user_id, visit_source, visit_id, created_at desc);
create index visit_admin_notes_log_ref_idx on public.visit_admin_notes (visit_user_id, log_visit_id);
create index visit_admin_notes_legacy_ref_idx on public.visit_admin_notes (legacy_visit_id);

alter table public.visit_admin_notes enable row level security;
revoke all on public.visit_admin_notes from public, anon, authenticated;
grant select on public.visit_admin_notes to authenticated;

create policy "Active admins and visit owners can read notes"
on public.visit_admin_notes for select to authenticated
using (exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active
    and (p.role = 'admin' or (p.role = 'sales_executive' and p.id = visit_admin_notes.visit_user_id))
));

create view public.visit_admin_note_flags with (security_invoker = true) as
select visit_user_id, visit_source, visit_id,
  bool_or(kind = 'ticket') as has_ticket,
  bool_or(kind = 'follow_up') as has_follow_up
from public.visit_admin_notes
group by visit_user_id, visit_source, visit_id;

revoke all on public.visit_admin_note_flags from public, anon, authenticated;
grant select on public.visit_admin_note_flags to authenticated;

create function public.add_visit_admin_note(
  p_id uuid, p_source text, p_visit_id uuid, p_visit_user_id uuid, p_kind text, p_message text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  author text;
  cleaned_message text := btrim(p_message, E' \n\r\t');
begin
  select coalesce(nullif(btrim(p.full_name), ''), 'Admin') into author
  from public.profiles p where p.id = caller and p.is_active and p.role = 'admin';
  if not found then
    raise exception 'Only active admins can send visit notes.' using errcode = '42501';
  end if;

  if p_kind is null or p_kind not in ('ticket', 'follow_up')
    or cleaned_message is null or char_length(cleaned_message) not between 1 and 1000 then
    raise exception 'Enter a visit note of up to 1000 characters.' using errcode = '22023';
  end if;

  if not (
    (p_source = 'log' and exists (
      select 1 from public.sales_visit_logs v where v.id = p_visit_id and v.user_id = p_visit_user_id
    )) or (p_source = 'legacy' and exists (
      select 1 from public.visits v where v.id = p_visit_id and v.user_id = p_visit_user_id
    ))
  ) or p_source is null then
    raise exception 'Visit no longer exists.' using errcode = 'P0002';
  end if;

  insert into public.visit_admin_notes (id, visit_source, visit_id, visit_user_id, kind, message, created_by, author_name)
  values (p_id, p_source, p_visit_id, p_visit_user_id, p_kind, cleaned_message, caller, author)
  on conflict (id) do nothing;

  if not exists (
    select 1 from public.visit_admin_notes n
    where n.id = p_id and n.visit_source = p_source and n.visit_id = p_visit_id
      and n.visit_user_id = p_visit_user_id and n.kind = p_kind and n.message = cleaned_message and n.created_by = caller
  ) then
    raise exception 'Could not save this visit note.' using errcode = '22023';
  end if;
  return p_id;
end;
$$;

-- The Admin route opens either source without relying on the legacy tables'
-- sales-only read policies.
create function public.admin_visit_detail(p_source text, p_visit_id uuid, p_visit_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  salesperson text;
  detail jsonb;
begin
  if not exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  ) then
    raise exception 'Only active admins can open team visits.' using errcode = '42501';
  end if;

  select p.full_name into salesperson from public.profiles p where p.id = p_visit_user_id;
  if p_source = 'log' then
    select jsonb_build_object('source', 'log', 'salesperson', salesperson, 'visit', to_jsonb(v)) into detail
    from public.sales_visit_logs v where v.id = p_visit_id and v.user_id = p_visit_user_id;
  elsif p_source = 'legacy' then
    select jsonb_build_object(
      'source', 'legacy', 'salesperson', salesperson, 'visit', to_jsonb(v),
      'shop', case when s.id is not null then jsonb_build_object('name', s.name, 'area', s.area) end,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'kind', i.kind, 'quantity', i.quantity, 'rate', i.rate, 'below_min_rate', i.below_min_rate,
          'products', case when p.id is not null then jsonb_build_object('name', p.name, 'unit', p.unit) end
        ) order by i.id)
        from public.visit_items i left join public.products p on p.id = i.product_id where i.visit_id = v.id
      ), '[]'::jsonb),
      'photos', coalesce((
        select jsonb_agg(jsonb_build_object('id', photo.id, 'kind', photo.kind, 'storage_path', photo.storage_path) order by photo.id)
        from public.visit_photos photo where photo.visit_id = v.id
      ), '[]'::jsonb)
    ) into detail
    from public.visits v left join public.shops s on s.id = v.shop_id
    where v.id = p_visit_id and v.user_id = p_visit_user_id;
  end if;
  return detail;
end;
$$;

create function public.admin_can_read_legacy_visit_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  ) and exists (
    select 1 from public.visit_photos photo join public.visits v on v.id = photo.visit_id
    where photo.storage_path = p_path
  );
$$;

create policy "Active admins can read attached legacy visit photos"
on storage.objects for select to authenticated
using (bucket_id = 'visit-photos' and public.admin_can_read_legacy_visit_photo(name));

revoke all on function public.add_visit_admin_note(uuid, text, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_visit_detail(text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_can_read_legacy_visit_photo(text) from public, anon, authenticated;
grant execute on function public.add_visit_admin_note(uuid, text, uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_visit_detail(text, uuid, uuid) to authenticated;
grant execute on function public.admin_can_read_legacy_visit_photo(text) to authenticated;

notify pgrst, 'reload schema';

commit;
