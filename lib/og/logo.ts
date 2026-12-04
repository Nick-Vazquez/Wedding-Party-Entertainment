import sharp from 'sharp'
import { getSupabaseEnv } from '@/lib/supabase/env'

export type CardLogo = { src: string; width: number; height: number }

const MAX_BYTES = 10 * 1024 * 1024
const BOX = { width: 800, height: 320 }

// Satori can't decode WebP, so every logo is re-encoded as PNG. Throws on any failure.
export async function loadCardLogo(logoUrl: string): Promise<CardLogo> {
  // logo_url is DJ-writable and this runs for anonymous requests: only fetch our own bucket.
  const allowed = new URL('/storage/v1/object/public/event-logos/', getSupabaseEnv().url)
  const url = new URL(logoUrl)
  if (!url.href.startsWith(allowed.href)) throw new Error('Logo is not in event storage')

  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000), cache: 'no-store' })
  if (!res.ok) throw new Error(`Logo fetch failed: ${res.status}`)
  const bytes = await res.arrayBuffer()
  if (bytes.byteLength > MAX_BYTES) throw new Error('Logo too large')

  const { data, info } = await sharp(Buffer.from(bytes))
    .autoOrient()
    .resize({ ...BOX, fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true })

  return { src: `data:image/png;base64,${data.toString('base64')}`, width: info.width, height: info.height }
}
