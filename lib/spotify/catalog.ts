import type { MusicCatalog } from '@/lib/domain/musicCatalog'
import { getAppToken } from './appToken'
import { searchTracks } from './search'

export const spotifyCatalog: MusicCatalog = {
  search: async (query) => searchTracks(query, await getAppToken()),
}
