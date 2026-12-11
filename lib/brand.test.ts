import { describe, it, expect } from 'vitest'
import { getBrand } from './brand'

describe('getBrand', () => {
  it('falls back to placeholders', () => {
    expect(getBrand({})).toEqual({
      name: 'Your DJ Platform',
      tagline: 'Run the night from your phone.',
    })
  })
  it('trims env overrides', () => {
    expect(getBrand({ NEXT_PUBLIC_PRODUCT_NAME: ' Acme ' }).name).toBe('Acme')
    expect(getBrand({ NEXT_PUBLIC_PRODUCT_TAGLINE: ' Hi ' }).tagline).toBe('Hi')
  })
  it('falls back on empty or whitespace', () => {
    expect(getBrand({ NEXT_PUBLIC_PRODUCT_NAME: '   ' }).name).toBe('Your DJ Platform')
    expect(getBrand({ NEXT_PUBLIC_PRODUCT_NAME: '' }).name).toBe('Your DJ Platform')
  })
})
