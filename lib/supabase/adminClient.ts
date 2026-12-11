import 'server-only'
import { createClient } from '@supabase/supabase-js'

// Service-role client: bypasses RLS. Never import from client code.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL')

  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!secretKey) throw new Error('Missing SUPABASE_SECRET_KEY')

  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
