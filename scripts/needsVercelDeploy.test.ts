import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { needsVercelDeploy } from './needsVercelDeploy.mjs'

describe('needsVercelDeploy', () => {
  it.each([
    'supabase/migrations/0035_x.sql',
    'docs/superpowers/plans/x.md',
    'README.md',
    'lib/foo.test.ts',
    'components/Foo.test.tsx',
    'e2e/dj.spec.ts',
  ])('skips %s', (file) => {
    expect(needsVercelDeploy([file])).toBe(false)
  })

  it.each([
    'lib/supabase/serverClient.ts',
    'app/docs/page.tsx',
    'lib/test.ts',
    'package-lock.json',
    'vercel.json',
    '.github/workflows/deploy.yml',
  ])('deploys for %s', (file) => {
    expect(needsVercelDeploy([file])).toBe(true)
  })

  it('deploys when any one file needs it', () => {
    expect(needsVercelDeploy(['README.md', 'app/page.tsx'])).toBe(true)
  })

  it('skips an empty change set', () => {
    expect(needsVercelDeploy([])).toBe(false)
  })

  it('works as a stdin script', () => {
    const run = (input: string) =>
      execFileSync('node', ['scripts/needsVercelDeploy.mjs'], { input }).toString().trim()
    expect(run('README.md\n')).toBe('false')
    expect(run('README.md\napp/page.tsx\n')).toBe('true')
  })
})
