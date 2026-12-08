import { describe, expect, it } from 'vitest'
import { readCappedText } from './readCappedText'

const req = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request('http://x.test/', {
    method: 'PUT',
    body,
    headers,
    ...(body instanceof ReadableStream && { duplex: 'half' }),
  } as RequestInit)

describe('readCappedText', () => {
  it('returns the body under the cap, and empty text for no body', async () => {
    expect(await readCappedText(req('{"a":"é"}'), 100)).toBe('{"a":"é"}')
    expect(await readCappedText(req(null), 100)).toBe('')
  })

  it('counts bytes, not characters', async () => {
    expect(await readCappedText(req('éé'), 4)).toBe('éé')
    expect(await readCappedText(req('ééé'), 4)).toBeNull()
  })

  it('rejects on a declared length over the cap', async () => {
    expect(await readCappedText(req('x', { 'content-length': '999' }), 10)).toBeNull()
  })

  it('stops reading a stream once it passes the cap', async () => {
    let pulls = 0
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls++
        controller.enqueue(new Uint8Array(8))
      },
    })
    expect(await readCappedText(req(stream), 20)).toBeNull()
    expect(pulls).toBeLessThan(10)
  })
})
