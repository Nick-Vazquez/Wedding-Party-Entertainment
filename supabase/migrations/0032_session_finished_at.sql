-- Times the standings that stay on the big screen after a session ends.
alter table sessions add column finished_at timestamptz;

create function set_session_finished_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status <> 'finished' then
    new.finished_at := null;
  elsif old.status <> 'finished' then
    new.finished_at := now();
  end if;
  return new;
end;
$$;

create trigger sessions_finished_at
  before update of status on sessions
  for each row execute function set_session_finished_at();
