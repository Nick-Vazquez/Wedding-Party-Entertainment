import { createClient } from '@/lib/supabase/serverClient'

// Path is prefixed with the uploading user's id so the storage.objects RLS
// policies (migration 0006) can scope inserts/updates to
// (storage.foldername(name))[1] = auth.uid() — one planner can no longer
// overwrite another planner's floorplan object just by guessing its UUID.
// The filename itself stays an unguessable UUID, same as before.
export async function uploadFloorplan(file: File, userId: string): Promise<string> {
  const supabase = await createClient()
  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `${userId}/${crypto.randomUUID()}.${ext}`

  const { error } = await supabase.storage.from('floorplans').upload(path, file, {
    contentType: file.type,
  })
  if (error) throw error

  const { data } = supabase.storage.from('floorplans').getPublicUrl(path)
  return data.publicUrl
}
