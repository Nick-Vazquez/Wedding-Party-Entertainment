import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { needsSupabaseDeploy, needsVercelDeploy } from './deployTargets.mjs'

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
})

describe('needsSupabaseDeploy', () => {
  it.each([
    'supabase/config.jsonc',
    'supabase/.gitignore',
    'lib/supabase/serverClient.ts',
    'lib/db/events.ts',
    '.github/workflows/deploy.yml',
    'README.md',
  ])('skips %s', (file) => {
    expect(needsSupabaseDeploy([file])).toBe(false)
  })

  it('deploys when any one file is a migration', () => {
    expect(needsSupabaseDeploy(['app/page.tsx', 'supabase/migrations/0052_x.sql'])).toBe(true)
  })

  it('skips an empty change set', () => {
    expect(needsSupabaseDeploy([])).toBe(false)
  })
})

describe('stdin script', () => {
  const run = (input: string) =>
    execFileSync('node', ['scripts/deployTargets.mjs'], { input }).toString().trim()

  it('prints a GITHUB_OUTPUT line per target', () => {
    expect(run('README.md\n')).toBe('vercel=false\nsupabase=false')
    expect(run('app/page.tsx\n')).toBe('vercel=true\nsupabase=false')
    expect(run('supabase/migrations/0052_x.sql\n')).toBe('vercel=false\nsupabase=true')
  })
})
