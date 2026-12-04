import { realpathSync } from 'node:fs'
import { text } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'

const SKIPPABLE = /^(supabase|docs|e2e)\/|\.md$|\.test\.tsx?$/

/**
 * @param {string[]} files repo-relative paths changed since the last deploy
 * @returns {boolean}
 */
export function needsVercelDeploy(files) {
  return files.some((file) => !SKIPPABLE.test(file))
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = await text(process.stdin)
  console.log(needsVercelDeploy(input.split('\n').filter(Boolean)))
}
