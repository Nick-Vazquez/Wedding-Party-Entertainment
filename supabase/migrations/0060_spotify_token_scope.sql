-- B3: scopes Spotify granted, space-separated as in the token response. Null for
-- connections made before this column, which must reconnect to export playlists.
alter table dj_spotify_tokens add column if not exists scope text;
