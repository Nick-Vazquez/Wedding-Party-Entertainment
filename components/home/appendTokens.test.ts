import { describe, expect, it } from 'vitest'
import { appendTokens } from './appendTokens'

describe('appendTokens', () => {
  it('sets both tokens', () => {
    const fd = appendTokens(new FormData(), { v3Token: 'a', v2Token: 'b' })
    expect(fd.get('v3Token')).toBe('a')
    expect(fd.get('v2Token')).toBe('b')
  })

  it('omits null/empty tokens and clears stale ones', () => {
    const fd = new FormData()
    fd.set('v2Token', 'stale')
    appendTokens(fd, { v3Token: null, v2Token: '' })
    expect(fd.has('v3Token')).toBe(false)
    expect(fd.has('v2Token')).toBe(false)
  })

  it('leaves other fields alone', () => {
    const fd = new FormData()
    fd.set('email', 'x@y.com')
    appendTokens(fd, { v3Token: 't' })
    expect(fd.get('email')).toBe('x@y.com')
  })
})
