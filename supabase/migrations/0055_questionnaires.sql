-- B2: client planning questionnaire, one per event. Owner-only; the couple reaches it
-- only through the token functions below, keyed by sha256(token) hex.
create table questionnaires (
  event_id uuid primary key references events(id) on delete cascade,
  title text not null default 'Plan your music',
  intro text not null default '',
  questions jsonb not null default '[]',
  token_hash text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  token_created_at timestamptz,
  answers jsonb not null default '{}',
  answers_updated_at timestamptz,
  submitted_at timestamptz,
  applied_answers jsonb not null default '{}',
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint questionnaires_answers_is_object check (jsonb_typeof(answers) = 'object'),
  constraint questionnaires_questions_is_array check (jsonb_typeof(questions) = 'array'),
  constraint questionnaires_applied_answers_is_object check (jsonb_typeof(applied_answers) = 'object')
);

create trigger questionnaires_set_updated_at
  before update on questionnaires
  for each row execute function public.set_updated_at();

alter table questionnaires enable row level security;

create policy "dj manages own questionnaire" on questionnaires
  for all to authenticated
  using (event_id in (select id from events where dj_user_id = (select auth.uid())))
  with check (event_id in (select id from events where dj_user_id = (select auth.uid())));

grant select, insert, update, delete on questionnaires to authenticated;
grant all on questionnaires to service_role;

-- Only the listed fields leave this function: no event id, DJ id or join code.
-- null for an unknown or malformed hash.
create function questionnaire_for_token(p_hash text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'eventName', e.name,
    'startsAt', e.starts_at,
    'timezone', e.timezone,
    'djFooter', case
      when coalesce(e.branding->>'showDjFooter', '') = 'false' or p.dj_user_id is null then null
      else jsonb_build_object(
        'businessName', p.business_name,
        'logoUrl', p.logo_url,
        'bookingUrl', p.booking_url,
        'instagramHandle', p.instagram_handle
      )
    end,
    'title', q.title,
    'intro', q.intro,
    'questions', q.questions,
    'answers', q.answers,
    'submitted', q.submitted_at is not null,
    'locked', q.locked_at is not null
  )
  from public.questionnaires q
  join public.events e on e.id = q.event_id
  left join public.dj_profiles p on p.dj_user_id = e.dj_user_id
  where p_hash ~ '^[0-9a-f]{64}$' and q.token_hash = p_hash;
$$;

-- 'inactive' | 'locked' | 'invalid' | 'ok'. Saving after submit is allowed until locked.
create function save_questionnaire_answers(p_hash text, p_answers jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_locked_at timestamptz;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    return 'inactive';
  end if;
  select locked_at into v_locked_at
    from public.questionnaires where token_hash = p_hash for update;
  if not found then
    return 'inactive';
  end if;
  if v_locked_at is not null then
    return 'locked';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object'
     or octet_length(p_answers::text) > 65536 then
    return 'invalid';
  end if;
  update public.questionnaires
    set answers = p_answers, answers_updated_at = now()
    where token_hash = p_hash;
  return 'ok';
end;
$$;

-- Same codes ('invalid' unused). Keeps the first submit time.
create function submit_questionnaire(p_hash text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_locked_at timestamptz;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    return 'inactive';
  end if;
  select locked_at into v_locked_at
    from public.questionnaires where token_hash = p_hash for update;
  if not found then
    return 'inactive';
  end if;
  if v_locked_at is not null then
    return 'locked';
  end if;
  update public.questionnaires
    set submitted_at = coalesce(submitted_at, now())
    where token_hash = p_hash;
  return 'ok';
end;
$$;

revoke execute on function questionnaire_for_token(text), save_questionnaire_answers(text, jsonb),
  submit_questionnaire(text) from anon;
revoke execute on function questionnaire_for_token(text), save_questionnaire_answers(text, jsonb),
  submit_questionnaire(text) from public;
grant execute on function questionnaire_for_token(text), save_questionnaire_answers(text, jsonb),
  submit_questionnaire(text) to anon, authenticated;
