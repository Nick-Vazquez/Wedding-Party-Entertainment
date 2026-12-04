// For refetch-on-event: never overlaps (so an older response can't overwrite a
// newer one) and folds a burst of events into one follow-up run.
export function coalesce(task: () => Promise<void>): () => void {
  let running = false
  let again = false
  return async function run() {
    if (running) {
      again = true
      return
    }
    running = true
    do {
      again = false
      await task().catch(() => {})
    } while (again)
    running = false
  }
}
