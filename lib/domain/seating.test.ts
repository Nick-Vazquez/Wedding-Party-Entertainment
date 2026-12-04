import { describe, it, expect } from 'vitest'
import { effectiveTable, isTriviaLive, manualPickFor } from './seating'

const tables = [{ id: 't1' }, { id: 't2' }]

describe('effectiveTable', () => {
  it('uses the assigned seat without a manual pick', () => {
    expect(effectiveTable(tables, null, 't2')).toEqual({ id: 't2' })
  })

  it('lets a manual pick win over the seat', () => {
    expect(effectiveTable(tables, 't1', 't2')).toEqual({ id: 't1' })
  })

  it('ignores a pick for a deleted table', () => {
    expect(effectiveTable(tables, 'gone', 't2')).toEqual({ id: 't2' })
  })

  it('is null when neither resolves', () => {
    expect(effectiveTable(tables, null, null)).toBeNull()
    expect(effectiveTable(tables, null, 'gone')).toBeNull()
  })
})

describe('manualPickFor', () => {
  it('stores nothing when the pick is the assigned seat', () => {
    expect(manualPickFor('t1', 't1')).toBeNull()
  })

  it('stores any other pick, seated or not', () => {
    expect(manualPickFor('t2', 't1')).toBe('t2')
    expect(manualPickFor('t2', null)).toBe('t2')
  })
})

describe('isTriviaLive', () => {
  it('covers running and revealed only', () => {
    expect(['running', 'revealed'].map(isTriviaLive)).toEqual([true, true])
    expect(['pending', 'finished', null].map(isTriviaLive)).toEqual([false, false, false])
  })
})
