import { describe, it, expect, vi, afterEach } from 'vitest'
import { z } from 'zod'
import { parseTemplates, templatesFor, type PlanningTemplate } from './planningTemplates'

const bodySchema = z.object({ items: z.array(z.string()) })

afterEach(() => vi.restoreAllMocks())

describe('parseTemplates', () => {
  it('skips rows whose body fails the schema and logs, keeping the rest', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const result = parseTemplates(
      [
        { id: 'a', kind: 'run_of_show', name: 'Good', body: { items: ['x'] } },
        { id: 'b', kind: 'run_of_show', name: 'Bad', body: { items: 3 } },
        { id: 'c', kind: 'run_of_show', name: 'Also good', body: { items: [] } },
      ],
      'run_of_show',
      bodySchema
    )
    expect(result.map((t) => t.id)).toEqual(['a', 'c'])
    expect(result[0]).toEqual({ id: 'a', kind: 'run_of_show', name: 'Good', body: { items: ['x'] }, builtIn: false })
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('skips rows of a different kind', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const result = parseTemplates(
      [
        { id: 'a', kind: 'questionnaire', name: 'Q', body: { items: [] } },
        { id: 'b', kind: 'run_of_show', name: 'R', body: { items: [] } },
      ],
      'run_of_show',
      bodySchema
    )
    expect(result.map((t) => t.id)).toEqual(['b'])
  })

  it('skips malformed rows without throwing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(parseTemplates([null, 'x', { id: 1 }], 'run_of_show', bodySchema)).toEqual([])
  })
})

describe('templatesFor', () => {
  it('orders built-in first', () => {
    const mk = (name: string, builtIn: boolean): PlanningTemplate<string> => ({
      id: builtIn ? null : name,
      kind: 'run_of_show',
      name,
      body: '',
      builtIn,
    })
    const result = templatesFor([mk('Standard wedding', true)], [mk('Mine', false)])
    expect(result.map((t) => t.name)).toEqual(['Standard wedding', 'Mine'])
  })
})
