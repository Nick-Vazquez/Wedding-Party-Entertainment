import type { SongRef } from './songRef'

export type PlaylistResult =
  // url is '' when no song could be sent, so no playlist was created.
  | { status: 'ok'; url: string; exported: number; skipped: SongRef[] }
  // incomplete: the playlist was created before Spotify turned the request down.
  | { status: 'reconnect'; incomplete?: true }
  | { status: 'not_allowed'; incomplete?: true }
  | { status: 'failed' }

export interface PlaylistExporter {
  createPlaylist(name: string, songs: SongRef[]): Promise<PlaylistResult>
}

export function hasPlaylistScope(scopes: string[] | null): boolean {
  return scopes?.includes('playlist-modify-private') ?? false
}
