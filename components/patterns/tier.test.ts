import { describe, it, expect } from 'vitest'
import { tierForWidth } from './tier'

describe('tierForWidth', () => {
  it('is phone below 1024px', () => {
    expect(tierForWidth(0)).toBe('phone')
    expect(tierForWidth(390)).toBe('phone')
    expect(tierForWidth(1023)).toBe('phone')
  })

  it('is desktop from 1024px up to 1279px', () => {
    expect(tierForWidth(1024)).toBe('desktop')
    expect(tierForWidth(1279)).toBe('desktop')
  })

  it('is wide from 1280px', () => {
    expect(tierForWidth(1280)).toBe('wide')
    expect(tierForWidth(2560)).toBe('wide')
  })
})
