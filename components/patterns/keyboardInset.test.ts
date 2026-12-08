import { describe, it, expect } from 'vitest'
import { keyboardInset } from './keyboardInset'

describe('keyboardInset', () => {
  it('is zero with no keyboard', () => {
    expect(keyboardInset(844, 844, 0)).toBe(0)
  })

  it('is the height hidden below the visual viewport', () => {
    expect(keyboardInset(844, 508, 0)).toBe(336)
  })

  it('subtracts the visual viewport offset when the page is panned', () => {
    expect(keyboardInset(844, 508, 100)).toBe(236)
  })

  it('never goes negative', () => {
    expect(keyboardInset(800, 820, 0)).toBe(0)
  })

  it('rounds fractional viewport sizes', () => {
    expect(keyboardInset(844, 507.6, 0)).toBe(336)
  })
})
