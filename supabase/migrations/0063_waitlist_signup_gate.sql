-- "Before User Created" auth hook: only emails the owner approved on the
-- waitlist may create an account. Not security definer; GoTrue runs it as
-- supabase_auth_admin, which is granted exactly what it reads.
-- Keep the message in sync with REJECTION_MESSAGE in app/dj/login/page.tsx.
create or replace function public.hook_require_approved_waitlist(event jsonb)
returns jsonb
language plpgsql
stable
as $$
begin
  if exists (
    select 1
    from public.waitlist_signups
    where email = lower(btrim(event->'user'->>'email'))
      and approved_at is not null
  ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error',
    jsonb_build_object('http_code', 403, 'message', 'Email is not approved for early access')
  );
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_require_approved_waitlist(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_require_approved_waitlist(jsonb) from authenticated, anon, public;
grant select on public.waitlist_signups to supabase_auth_admin;
