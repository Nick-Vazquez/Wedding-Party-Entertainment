import { describe, it, expect } from 'vitest'
import { formatAutosaveStatus } from './autosaveStatus'

describe('formatAutosaveStatus', () => {
  it('shows Saving… while a save is in flight, regardless of dirty state', () => {
    expect(formatAutosaveStatus({ isSaving: true, isDirty: true, lastSavedAt: null, now: new Date() })).toBe('Saving…')
  })

  it('shows Unsaved changes when dirty and not saving', () => {
    expect(formatAutosaveStatus({ isSaving: false, isDirty: true, lastSavedAt: null, now: new Date() })).toBe('Unsaved changes')
  })

  it('shows nothing when clean and never saved', () => {
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt: null, now: new Date() })).toBe('')
  })

  it('shows "Last saved just now" under 5 seconds', () => {
    const now = new Date('2026-01-01T00:00:04Z')
    const lastSavedAt = new Date('2026-01-01T00:00:00Z')
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt, now })).toBe('Last saved just now')
  })

  it('shows seconds-ago between 5 and 59 seconds', () => {
    const now = new Date('2026-01-01T00:00:30Z')
    const lastSavedAt = new Date('2026-01-01T00:00:00Z')
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt, now })).toBe('Last saved 30s ago')
  })

  it('shows minutes-ago at 60 seconds and above', () => {
    const now = new Date('2026-01-01T00:02:00Z')
    const lastSavedAt = new Date('2026-01-01T00:00:00Z')
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt, now })).toBe('Last saved 2m ago')
  })

  it('shows hours-ago at 60 minutes and above', () => {
    const now = new Date('2026-01-01T02:00:00Z')
    const lastSavedAt = new Date('2026-01-01T00:00:00Z')
    expect(formatAutosaveStatus({ isSaving: false, isDirty: false, lastSavedAt, now })).toBe('Last saved 2h ago')
  })
})
