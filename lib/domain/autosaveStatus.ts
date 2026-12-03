export function formatAutosaveStatus({
  isSaving,
  isDirty,
  lastSavedAt,
  now,
}: {
  isSaving: boolean
  isDirty: boolean
  lastSavedAt: Date | null
  now: Date
}): string {
  // Priority 1: show Saving… if a save is in flight
  if (isSaving) {
    return 'Saving…'
  }

  // Priority 2: show Unsaved changes if dirty
  if (isDirty) {
    return 'Unsaved changes'
  }

  // Priority 3: show nothing if never saved
  if (lastSavedAt === null) {
    return ''
  }

  // Priority 4: compute and format elapsed time
  const elapsedSeconds = Math.floor((now.getTime() - lastSavedAt.getTime()) / 1000)

  if (elapsedSeconds < 5) {
    return 'Last saved just now'
  }

  if (elapsedSeconds < 60) {
    return `Last saved ${elapsedSeconds}s ago`
  }

  if (elapsedSeconds < 3600) {
    return `Last saved ${Math.floor(elapsedSeconds / 60)}m ago`
  }

  return `Last saved ${Math.floor(elapsedSeconds / 3600)}h ago`
}
