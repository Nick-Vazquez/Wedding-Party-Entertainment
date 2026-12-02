import { getAppToken } from '@/lib/spotify/appToken'
import { searchTracks } from '@/lib/spotify/search'

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q') ?? ''
  if (!query) return Response.json({ tracks: [] })

  try {
    const token = await getAppToken()
    const tracks = await searchTracks(query, token)
    return Response.json({ tracks })
  } catch (err) {
    console.error('Spotify search route failed', err)
    return Response.json({ error: 'SPOTIFY_SEARCH_FAILED' }, { status: 502 })
  }
}
