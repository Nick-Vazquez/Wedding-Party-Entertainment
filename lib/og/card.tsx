import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { CARD_SIZE } from './cardSize'
import type { CardLogo } from './logo'

// sRGB values of the design tokens in globals.css; Satori can't read oklch or CSS variables.
const BACKGROUND = '#ffffff'
const FOREGROUND = '#0a0a0a'
const MUTED = '#737373'

export type Card = { title: string; detail?: string | null; logo?: CardLogo | null }

// Resolves to PNG bytes. ImageResponse renders lazily, so reading the body here is what
// makes render errors catchable.
export async function renderCard({ title, detail, logo }: Card): Promise<ArrayBuffer> {
  const response = new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 60,
          background: BACKGROUND,
          color: FOREGROUND,
          textAlign: 'center',
        }}
      >
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo.src} alt="" width={logo.width} height={logo.height} style={{ marginBottom: 36 }} />
        )}
        <div
          style={{
            display: 'block',
            lineClamp: 2,
            maxWidth: 1080,
            fontSize: title.length > 32 ? 52 : 72,
            lineHeight: 1.15,
            wordBreak: 'break-word',
          }}
        >
          {title}
        </div>
        {detail && <div style={{ marginTop: 20, fontSize: 34, color: MUTED }}>{detail}</div>}
      </div>
    ),
    CARD_SIZE
  )
  const png = await response.arrayBuffer()
  if (png.byteLength === 0) throw new Error('Empty card render')
  return png
}

// Last resort when even the generic card can't be drawn.
export async function blankCard(): Promise<Uint8Array<ArrayBuffer>> {
  const png = await sharp({ create: { ...CARD_SIZE, channels: 3, background: BACKGROUND } }).png().toBuffer()
  return new Uint8Array(png)
}
