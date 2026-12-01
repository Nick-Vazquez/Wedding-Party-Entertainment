import { createClient } from '@/lib/supabase/serverClient'
import { buildAuthorizeUrl } from '@/lib/spotify/oauth'
import { redirect } from 'next/navigation'

export async function GET() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/dj/login')
  redirect(buildAuthorizeUrl(data.user.id))
}
