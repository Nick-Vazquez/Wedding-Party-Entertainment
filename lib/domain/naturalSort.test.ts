import { describe, it, expect } from 'vitest'
import { naturalCompare } from './naturalSort'

describe('naturalCompare', () => {
  it('orders numeric runs by value', () => {
    expect(['10', '2', '1', '11', '3'].sort(naturalCompare)).toEqual(['1', '2', '3', '10', '11'])
  })

  it('orders mixed table labels naturally', () => {
    expect(['10', '2', '1', 'Head table', 'Table 3', 'Table 12'].sort(naturalCompare)).toEqual([
      '1',
      '2',
      '10',
      'Head table',
      'Table 3',
      'Table 12',
    ])
  })

  it('compares numbers inside text', () => {
    expect(naturalCompare('Table 2', 'Table 10')).toBeLessThan(0)
  })

  it('ignores case', () => {
    expect(naturalCompare('head table', 'Head Table')).toBe(0)
  })
})
