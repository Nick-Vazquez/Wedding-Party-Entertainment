import { createClient } from '@/lib/supabase/serverClient'

export async function uploadFloorplan(file: File): Promise<string> {
  const supabase = await createClient()
  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `${crypto.randomUUID()}.${ext}`

  const { error } = await supabase.storage.from('floorplans').upload(path, file, {
    contentType: file.type,
  })
  if (error) throw error

  const { data } = supabase.storage.from('floorplans').getPublicUrl(path)
  return data.publicUrl
}
