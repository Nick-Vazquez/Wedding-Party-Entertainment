import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { getSupabaseEnv } from './env'

export async function createClient() {
  // supabase-js reads Date.now() while loading the session, which Cache
  // Components rejects during prerender.
  await connection()
  const cookieStore = await cookies()
  const { url, anonKey } = getSupabaseEnv()

  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
      },
    },
  })
}
