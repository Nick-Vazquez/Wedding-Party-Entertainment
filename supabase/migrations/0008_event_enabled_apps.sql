alter table events add column enabled_apps text[] not null default
  array['trivia', 'song_requests'];
