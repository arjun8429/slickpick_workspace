begin;

grant update (shop_name, shop_address, requirement, quote_shared, follow_up_date, remarks, photo_path)
  on public.sales_visit_logs to authenticated;
grant delete on public.sales_visit_logs to authenticated;

drop policy if exists "Active sales executives can edit their own visit logs" on public.sales_visit_logs;
create policy "Active sales executives can edit their own visit logs"
on public.sales_visit_logs for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles as profile
    where profile.id = (select auth.uid()) and profile.is_active and profile.role = 'sales_executive'
  )
)
with check (user_id = (select auth.uid()));

drop policy if exists "Active sales executives can delete their own visit logs" on public.sales_visit_logs;
create policy "Active sales executives can delete their own visit logs"
on public.sales_visit_logs for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles as profile
    where profile.id = (select auth.uid()) and profile.is_active and profile.role = 'sales_executive'
  )
);

-- The Storage API needs to see the caller's files after a visit releases them.
drop policy if exists "Active sales executives can see their own visit photos" on storage.objects;
create policy "Active sales executives can see their own visit photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'sales-visit-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles as profile
    where profile.id = (select auth.uid()) and profile.is_active and profile.role = 'sales_executive'
  )
);

drop policy if exists "Active sales executives can remove unused visit photos" on storage.objects;
create policy "Active sales executives can remove unused visit photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'sales-visit-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles as profile
    where profile.id = (select auth.uid()) and profile.is_active and profile.role = 'sales_executive'
  )
  and not exists (
    select 1 from public.sales_visit_logs as log
    where log.user_id = (select auth.uid()) and log.photo_path = objects.name
  )
);

notify pgrst, 'reload schema';

commit;
