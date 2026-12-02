// Playwright fixture wrapping seed.ts: spec files import { test, expect } from
// './helpers/fixtures' instead of '@playwright/test' to get an isolated,
// auto-torn-down event+DJ+tables per test without writing their own
// beforeEach/afterEach. Use the `seedEvent`/`teardownEvent`/`seedGuest`/
// `seedQuestion`/`seedSongRequest` primitives directly for anything the fixture
// doesn't already shape (extra guests, questions, pre-existing requests, etc).
import { test as base } from '@playwright/test'
import { seedEvent, teardownEvent, type SeededEvent } from './seed'

export const test = base.extend<{ seededEvent: SeededEvent }>({
  seededEvent: async ({}, use) => {
    const seeded = await seedEvent({ tableCount: 2 })
    try {
      await use(seeded)
    } finally {
      await teardownEvent(seeded)
    }
  },
})

export { expect } from '@playwright/test'
