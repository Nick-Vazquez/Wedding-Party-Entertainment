import { describe, it, expect } from 'vitest'
import { coalesce } from './coalesce'

describe('coalesce', () => {
  it('runs once more, not once per call, for calls made while running', async () => {
    const releases: (() => void)[] = []
    let runs = 0
    const run = coalesce(() => {
      runs++
      return new Promise<void>((resolve) => releases.push(resolve))
    })
    run()
    run()
    run()
    expect(runs).toBe(1)
    releases[0]()
    await new Promise((r) => setTimeout(r))
    expect(runs).toBe(2)
    releases[1]()
    await new Promise((r) => setTimeout(r))
    expect(runs).toBe(2)
  })

  it('keeps working after a failure', async () => {
    let runs = 0
    const run = coalesce(async () => {
      runs++
      throw new Error('offline')
    })
    run()
    await new Promise((r) => setTimeout(r))
    run()
    expect(runs).toBe(2)
  })
})
