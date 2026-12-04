import type { MusicCatalog } from '@/lib/domain/musicCatalog'
import { spotifyCatalog } from '@/lib/spotify/catalog'

const catalog: MusicCatalog = spotifyCatalog

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q') ?? ''
  if (!query) return Response.json({ tracks: [] })

  try {
    return Response.json({ tracks: await catalog.search(query) })
  } catch (err) {
    console.error('Music search route failed', err)
    return Response.json({ error: 'MUSIC_SEARCH_FAILED' }, { status: 502 })
  }
}
