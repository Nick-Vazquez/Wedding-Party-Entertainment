import QRCode from 'qrcode'
import sharp from 'sharp'

const LOGO_SIZE_RATIO = 0.2
const LOGO_FETCH_TIMEOUT_MS = 3000

async function resolveLogoBuffer(logoUrl: string): Promise<Buffer | null> {
  try {
    if (logoUrl.startsWith('data:')) {
      const base64 = logoUrl.split(',')[1] ?? ''
      return Buffer.from(base64, 'base64')
    }
    const res = await fetch(logoUrl, { signal: AbortSignal.timeout(LOGO_FETCH_TIMEOUT_MS) })
    if (!res.ok) return null
    return Buffer.from(await res.arrayBuffer())
  } catch (err) {
    console.error('Failed to fetch QR logo', err)
    return null
  }
}

async function resolveLogoDataUri(logoUrl: string): Promise<string | null> {
  if (logoUrl.startsWith('data:')) return logoUrl
  const buffer = await resolveLogoBuffer(logoUrl)
  if (!buffer) return null
  try {
    const metadata = await sharp(buffer).metadata()
    const format = metadata.format ?? 'png'
    return `data:image/${format};base64,${buffer.toString('base64')}`
  } catch (err) {
    console.error('Failed to encode QR logo', err)
    return null
  }
}

export async function buildQrSvg(url: string, logoUrl?: string): Promise<string> {
  const svg = await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'H' })
  if (!logoUrl) return svg

  const dataUri = await resolveLogoDataUri(logoUrl)
  if (!dataUri) return svg

  const viewBoxMatch = svg.match(/viewBox="0 0 (\d+) (\d+)"/)
  const size = viewBoxMatch ? Number(viewBoxMatch[1]) : 100
  const logoSize = size * LOGO_SIZE_RATIO
  const offset = (size - logoSize) / 2

  const overlay = `<rect x="${offset}" y="${offset}" width="${logoSize}" height="${logoSize}" rx="${logoSize * 0.1}" fill="#fff"/><image x="${offset}" y="${offset}" width="${logoSize}" height="${logoSize}" href="${dataUri}"/>`

  return svg.replace('</svg>', `${overlay}</svg>`)
}

export async function buildQrPng(url: string, logoUrl?: string): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(url, { type: 'png', errorCorrectionLevel: 'H', width: 1024 })
  if (!logoUrl) return qrBuffer

  const rawLogoBuffer = await resolveLogoBuffer(logoUrl)
  if (!rawLogoBuffer) return qrBuffer

  try {
    const logoSize = Math.round(1024 * LOGO_SIZE_RATIO)
    const resizedLogo = await sharp(rawLogoBuffer)
      .resize(logoSize, logoSize, { fit: 'contain', background: '#fff' })
      .flatten({ background: '#fff' })
      .toBuffer()

    return await sharp(qrBuffer)
      .composite([{ input: resizedLogo, gravity: 'center' }])
      .png()
      .toBuffer()
  } catch (err) {
    console.error('Failed to composite QR logo', err)
    return qrBuffer
  }
}
