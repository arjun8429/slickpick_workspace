begin;

create or replace function public.reset_own_attendance(p_attendance_id uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
  with caller as (
    select auth.uid() as user_id,
      (statement_timestamp() at time zone 'Asia/Kolkata')::date as today
  )
  delete from public.attendance as entry
  using caller
  where entry.id = p_attendance_id
    and entry.user_id = caller.user_id
    and entry.work_date <= caller.today
    and (entry.work_date = caller.today or entry.end_time is null)
    and exists (
      select 1
      from public.profiles as profile
      where profile.id = caller.user_id
        and profile.is_active
        and profile.role = 'sales_executive'
    )
  returning entry.id;
$$;

revoke all on function public.reset_own_attendance(uuid) from public, anon;
grant execute on function public.reset_own_attendance(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
