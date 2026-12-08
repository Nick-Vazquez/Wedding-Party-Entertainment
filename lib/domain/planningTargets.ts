import type { ApplyAction } from './questionnaireApply'
import type { SongListKey } from './songLists'

// Doc 03 option D: the Planning sub-tabs, in strip order. Each is a URL segment.
export const PLANNING_TABS = [
  { key: 'run-of-show', label: 'Run of show' },
  { key: 'questionnaire', label: 'Questionnaire' },
  { key: 'songs', label: 'Songs' },
] as const

export type PlanningTab = (typeof PLANNING_TABS)[number]['key']

// Stable keys for rows a couple's change can land on. Rows tag themselves with the
// same key, so the changes rail can highlight them.
export const targetKey = {
  item: (id: string) => `item:${id}`,
  couple: () => 'couple',
  songList: (list: SongListKey) => `songs:${list}`,
  question: (id: string) => `question:${id}`,
}

export type ChangeTarget = { tab: PlanningTab; key: string }

// Where a change lands: the first action that touches a row wins. Changes that only get
// marked as seen (or can't be placed) point at their own questionnaire question.
export function changeTarget(questionId: string, actions: ApplyAction[]): ChangeTarget {
  for (const a of actions) {
    switch (a.kind) {
      case 'set_moment_song':
      case 'set_moment_people':
        return { tab: 'run-of-show', key: targetKey.item(a.itemId) }
      case 'set_couple_people':
      case 'set_couple_introduction':
        return { tab: 'run-of-show', key: targetKey.couple() }
      case 'add_songs':
      case 'remove_client_songs':
        return { tab: 'songs', key: targetKey.songList(a.list) }
      case 'mark_seen':
      case 'unplaceable':
        break
    }
  }
  return { tab: 'questionnaire', key: targetKey.question(questionId) }
}
