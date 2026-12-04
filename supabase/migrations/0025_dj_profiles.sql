-- DJ business profile (A2), shown to guests as the "Music by ..." footer.
create table dj_profiles (
  dj_user_id uuid primary key references auth.users(id) on delete cascade,
  business_name text,
  logo_url text,
  booking_url text,
  instagram_handle text
);

alter table dj_profiles enable row level security;

create policy "public reads dj profiles" on dj_profiles for select using (true);

create policy "dj inserts own profile" on dj_profiles
  for insert to authenticated
  with check ((select auth.uid()) = dj_user_id);

create policy "dj updates own profile" on dj_profiles
  for update to authenticated
  using ((select auth.uid()) = dj_user_id)
  with check ((select auth.uid()) = dj_user_id);

create policy "dj deletes own profile" on dj_profiles
  for delete to authenticated
  using ((select auth.uid()) = dj_user_id);

-- Explicit, for projects that don't auto-grant on new public tables.
grant select on dj_profiles to anon;
grant select, insert, update, delete on dj_profiles to authenticated;
grant all on dj_profiles to service_role;
