import { createClient } from '@/lib/supabase/serverClient'

export async function uploadEventLogo(file: File, userId: string): Promise<string> {
  const supabase = await createClient()
  const ext = file.name.split('.').pop() ?? 'png'
  const path = `${userId}/${crypto.randomUUID()}.${ext}`

  const { error } = await supabase.storage.from('event-logos').upload(path, file, {
    contentType: file.type,
  })
  if (error) throw error

  const { data } = supabase.storage.from('event-logos').getPublicUrl(path)
  return data.publicUrl
}
