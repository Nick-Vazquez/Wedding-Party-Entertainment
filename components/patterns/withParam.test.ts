import { describe, it, expect } from 'vitest'
import { withParam } from './withParam'

describe('withParam', () => {
  it('adds a parameter to an empty query', () => {
    expect(withParam('', 'guest', 'abc')).toBe('guest=abc')
  })

  it('accepts a leading question mark', () => {
    expect(withParam('?q=ana', 'guest', 'abc')).toBe('q=ana&guest=abc')
  })

  it('replaces an existing value and keeps the other parameters in place', () => {
    expect(withParam('guest=old&q=ana', 'guest', 'new')).toBe('guest=new&q=ana')
  })

  it('removes the parameter for null or an empty string', () => {
    expect(withParam('guest=abc&q=ana', 'guest', null)).toBe('q=ana')
    expect(withParam('guest=abc&q=ana', 'guest', '')).toBe('q=ana')
  })

  it('returns an empty string when nothing is left', () => {
    expect(withParam('guest=abc', 'guest', null)).toBe('')
  })

  it('encodes values', () => {
    expect(withParam('', 'q', 'a b&c')).toBe('q=a+b%26c')
  })
})
