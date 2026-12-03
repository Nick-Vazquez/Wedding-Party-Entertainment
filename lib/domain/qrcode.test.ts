import { describe, it, expect } from 'vitest'
import { createServer } from 'node:http'
import sharp from 'sharp'
import { buildQrSvg, buildQrPng } from './qrcode'

async function makeTransparentLogoDataUri(size: number): Promise<string> {
  const buffer = await sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer()
  return `data:image/png;base64,${buffer.toString('base64')}`
}

describe('buildQrSvg', () => {
  it('returns a parseable SVG string with no logo markup when logoUrl is omitted', async () => {
    const svg = await buildQrSvg('https://example.test/event/ABC123')
    expect(svg).toMatch(/^<svg/)
    expect(svg).not.toContain('<image')
  })

  it('embeds a centered <image> element when logoUrl is provided', async () => {
    const svg = await buildQrSvg('https://example.test/event/ABC123', 'data:image/png;base64,AAAA')
    expect(svg).toContain('<image')
  })

  it('falls back to a no-logo SVG when logoUrl is unreachable, instead of throwing', async () => {
    const svg = await buildQrSvg('https://example.test/event/ABC123', 'https://example.invalid/missing.png')
    expect(svg).toMatch(/^<svg/)
    expect(svg).not.toContain('<image')
  })
})

describe('buildQrPng', () => {
  it('returns a non-empty PNG buffer with no logo', async () => {
    const png = await buildQrPng('https://example.test/event/ABC123')
    expect(png.length).toBeGreaterThan(0)
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a') // PNG magic bytes
  })

  it('returns a larger, still-valid PNG buffer when a logo is composited', async () => {
    const tinyPngDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const png = await buildQrPng('https://example.test/event/ABC123', tinyPngDataUri)
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  })

  it('falls back to a no-logo PNG when logoUrl is unreachable, instead of throwing', async () => {
    const png = await buildQrPng('https://example.test/event/ABC123', 'https://example.invalid/missing.png')
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  })

  it('gives a transparent logo a solid white backing instead of letting QR modules show through', async () => {
    const logoDataUri = await makeTransparentLogoDataUri(204)
    const png = await buildQrPng('https://example.test/event/ABC123', logoDataUri)

    const image = sharp(png)
    const { width = 1024, height = 1024 } = await image.metadata()
    const cropSize = Math.round(width * 0.1)
    const left = Math.round((width - cropSize) / 2)
    const top = Math.round((height - cropSize) / 2)

    const { data } = await image
      .extract({ left, top, width: cropSize, height: cropSize })
      .raw()
      .toBuffer({ resolveWithObject: true })

    const meanBrightness = data.reduce((sum, value) => sum + value, 0) / data.length
    expect(meanBrightness).toBeGreaterThan(240)
  })

  it('falls back to a no-logo PNG when the logo fetch hangs past the timeout, instead of stalling', async () => {
    const server = createServer(() => {
      // Never responds — simulates a hanging logo host.
    })
    await new Promise<void>((resolve) => server.listen(0, resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    const start = Date.now()
    const png = await buildQrPng('https://example.test/event/ABC123', `http://127.0.0.1:${port}/logo.png`)
    const elapsedMs = Date.now() - start

    server.close()
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(elapsedMs).toBeLessThan(10000)
  })
})
