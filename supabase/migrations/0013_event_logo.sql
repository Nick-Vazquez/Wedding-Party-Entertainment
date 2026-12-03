alter table events add column logo_url text;

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('event-logos', 'event-logos', true, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "public reads event logos" on storage.objects
  for select using (bucket_id = 'event-logos');

create policy "authenticated uploads event logos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'event-logos' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "authenticated replaces event logos" on storage.objects
  for update to authenticated
  using (bucket_id = 'event-logos' and (storage.foldername(name))[1] = (auth.uid())::text)
  with check (bucket_id = 'event-logos' and (storage.foldername(name))[1] = (auth.uid())::text);
