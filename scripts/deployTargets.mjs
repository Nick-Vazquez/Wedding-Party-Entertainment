import { realpathSync } from 'node:fs'
import { text } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'

const VERCEL_SKIPPABLE = /^(supabase|docs|e2e)\/|\.md$|\.test\.tsx?$/
// `supabase db push` applies only migrations; config.jsonc never reaches prod.
const SUPABASE_RELEVANT = /^supabase\/migrations\//

/**
 * @param {string[]} files repo-relative paths changed since the last deploy
 * @returns {boolean}
 */
export function needsVercelDeploy(files) {
  return files.some((file) => !VERCEL_SKIPPABLE.test(file))
}

/**
 * @param {string[]} files repo-relative paths changed since the last deploy
 * @returns {boolean}
 */
export function needsSupabaseDeploy(files) {
  return files.some((file) => SUPABASE_RELEVANT.test(file))
}

// Reads newline-separated paths on stdin; prints GITHUB_OUTPUT lines.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = (await text(process.stdin)).split('\n').filter(Boolean)
  console.log(`vercel=${needsVercelDeploy(files)}`)
  console.log(`supabase=${needsSupabaseDeploy(files)}`)
}
