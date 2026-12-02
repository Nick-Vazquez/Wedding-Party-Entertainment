-- supabase/migrations/0006_table_finder_hardening.sql
-- Final-review fixes for 0004_table_finder.sql. 0004 is treated as immutable
-- (already applied locally); all corrections land here instead.

-- F2: 0004 installed pg_trgm with a bare `create extension if not exists
-- pg_trgm`, which lands it in whatever schema happens to resolve first --
-- locally that's `public`, but on a hosted Supabase project pg_trgm is
-- conventionally pre-installed in the `extensions` schema. If it's already
-- there, `create extension if not exists` silently no-ops and a
-- search_path of only `public` can no longer resolve similarity(), breaking
-- every guest search in production. Widen both security-definer functions'
-- search_path so similarity() resolves regardless of which schema the
-- extension ultimately lives in.
alter function search_guests(uuid, text, real, integer) set search_path = public, extensions;
alter function get_guest_by_id(uuid, uuid) set search_path = public, extensions;

-- F4: the 0004 storage.objects policies for the floorplans bucket only
-- checked bucket_id, with no ownership scoping -- any authenticated user
-- (this is an explicitly multi-tenant, multi-event app) could overwrite or
-- deface any other planner's floorplan object once they knew or guessed its
-- UUID path. Re-scope both policies to the uploader's own folder, matching
-- the `${userId}/${uuid}.${ext}` path lib/storage/floorplans.ts now writes.
drop policy "authenticated uploads floorplans" on storage.objects;
drop policy "authenticated replaces floorplans" on storage.objects;

create policy "authenticated uploads floorplans" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'floorplans' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "authenticated replaces floorplans" on storage.objects
  for update to authenticated
  using (bucket_id = 'floorplans' and (storage.foldername(name))[1] = (auth.uid())::text)
  with check (bucket_id = 'floorplans' and (storage.foldername(name))[1] = (auth.uid())::text);

-- F4: the bucket also had no allowed_mime_types, so contentType (client-
-- controlled) doubled as unrestricted file hosting on the Supabase domain.
update storage.buckets
set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
where id = 'floorplans';

-- F7: cheap correctness-of-habit indexes for the guests table's two FK/filter
-- columns -- trivial at today's scale, but free given this migration already
-- exists.
create index if not exists guests_event_id_idx on guests (event_id);
create index if not exists guests_table_id_idx on guests (table_id);
