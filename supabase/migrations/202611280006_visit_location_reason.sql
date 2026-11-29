begin;

alter table public.sales_visit_logs
  add column if not exists no_location_reason text,
  drop constraint if exists sales_visit_logs_no_location_reason_check,
  add constraint sales_visit_logs_no_location_reason_check check (
    no_location_reason is null or (
      gps_lat is null and gps_lng is null and gps_accuracy_m is null
      and no_location_reason ~ '[^[:space:]]'
      and char_length(no_location_reason) <= 500
    )
  );

create or replace function public.require_new_visit_location_reason()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.visit_type is not null
    and (new.gps_lat is null or new.gps_lng is null)
    and new.no_location_reason is null then
    raise exception 'A reason is required when saving a visit without location.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.require_new_visit_location_reason() from public, anon, authenticated;

drop trigger if exists require_new_visit_location_reason on public.sales_visit_logs;
create trigger require_new_visit_location_reason
before insert on public.sales_visit_logs
for each row execute function public.require_new_visit_location_reason();

grant insert (no_location_reason) on public.sales_visit_logs to authenticated;

notify pgrst, 'reload schema';

commit;
