import type { SongRef } from './songRef'
import type { AnnouncedPerson, RunOfShowItem } from './runOfShow'
import type { EventSong, SongListKey } from './songLists'
import { sameSong } from './songMatch'
import { INSERTABLE_MOMENTS, STANDARD_WEDDING } from './runOfShowTemplates'
import type { Answer, Answers, Question } from './questionnaire'

export type Change = {
  questionId: string
  label: string
  before: Answer | undefined
  after: Answer | undefined
}

export type ApplyAction =
  | { kind: 'set_moment_song'; itemId: string; song: SongRef | null; note: string }
  | { kind: 'set_moment_people'; itemId: string; people: AnnouncedPerson[] }
  | { kind: 'set_couple_people'; people: { name: string; phonetic: string }[] }
  | { kind: 'set_couple_introduction'; text: string }
  | { kind: 'set_contact_name'; text: string }
  // Format is validated when executed; an invalid number fails that question's apply.
  | { kind: 'set_contact_phone'; text: string }
  | { kind: 'add_songs'; list: SongListKey; songs: SongRef[] }
  | { kind: 'remove_client_songs'; list: SongListKey; songIds: string[] }
  | { kind: 'mark_seen' }
  | { kind: 'unplaceable'; reason: string }

export type ApplyContext = { items: RunOfShowItem[]; songs: EventSong[] }

// Key-order independent, so a re-saved identical answer is not a change.
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

// Short stable hash of an answer (FNV-1a over the stable string). The review panel sends it back so
// the server can tell the DJ approved exactly the value that is about to be applied.
export function fingerprintAnswer(a: Answer | undefined): string {
  const str = stable(a)
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0') + str.length.toString(16)
}

function isEmpty(a: Answer | undefined): boolean {
  if (a === undefined) return true
  if (typeof a === 'string') return a === ''
  if (Array.isArray(a)) return a.length === 0
  return a.song === null && a.note === ''
}

export function diffAnswers(questions: Question[], applied: Answers, current: Answers): Change[] {
  const out: Change[] = []
  for (const q of questions) {
    if (q.type === 'section') continue
    const before = Object.hasOwn(applied, q.id) ? applied[q.id] : undefined
    const after = Object.hasOwn(current, q.id) ? current[q.id] : undefined
    if (isEmpty(before) && isEmpty(after)) continue
    if (stable(before) === stable(after)) continue
    out.push({ questionId: q.id, label: q.label, before, after })
  }
  return out
}

export function humanizeMomentKey(key: string): string {
  const known = [...STANDARD_WEDDING.body.items, ...INSERTABLE_MOMENTS].find((t) => t.momentKey === key)
  if (known) return known.title
  const text = key.replace(/_/g, ' ').trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const asSongs = (a: Answer | undefined): SongRef[] => (Array.isArray(a) ? (a as SongRef[]) : [])

export function planApply(change: Change, question: Question, ctx: ApplyContext): ApplyAction[] {
  if (isEmpty(change.before) && isEmpty(change.after)) return []
  const { before, after } = change
  const unplaceable = (key: string): ApplyAction[] => [
    { kind: 'unplaceable', reason: `Can't place: no ${humanizeMomentKey(key)} moment in the run of show` },
  ]
  switch (question.type) {
    case 'moment_song': {
      const item = ctx.items.find((i) => i.momentKey === question.momentKey)
      if (!item) return unplaceable(question.momentKey)
      const a = after !== undefined && !Array.isArray(after) && typeof after === 'object' ? after : null
      const song = a && 'song' in a ? a.song : null
      const note = a && 'note' in a ? a.note : ''
      return [{ kind: 'set_moment_song', itemId: item.id, song, note }]
    }
    case 'people': {
      const people = Array.isArray(after) ? (after as AnnouncedPerson[]) : []
      if (question.target.kind === 'couple') {
        return [{ kind: 'set_couple_people', people: people.map((p) => ({ name: p.name, phonetic: p.phonetic })) }]
      }
      const momentKey = question.target.momentKey
      const item = ctx.items.find((i) => i.momentKey === momentKey)
      if (!item) return unplaceable(momentKey)
      return [{ kind: 'set_moment_people', itemId: item.id, people }]
    }
    case 'short_text': {
      const text = typeof after === 'string' ? after : ''
      switch (question.target) {
        case 'couple_introduction':
          return [{ kind: 'set_couple_introduction', text }]
        case 'contact_name':
          return [{ kind: 'set_contact_name', text: text.trim() }]
        case 'contact_phone':
          return [{ kind: 'set_contact_phone', text: text.trim() }]
        case 'none':
          return [{ kind: 'mark_seen' }]
      }
    }
    case 'song_list': {
      if (question.target === 'none') return [{ kind: 'mark_seen' }]
      const list = question.target
      const was = asSongs(before)
      const now = asSongs(after)
      const onList = ctx.songs.filter((s) => s.list === list)
      const added: SongRef[] = []
      for (const s of now) {
        if (was.some((w) => sameSong(w, s))) continue
        if (onList.some((e) => sameSong(e.song, s))) continue
        if (added.some((x) => sameSong(x, s))) continue
        added.push(s)
      }
      const removed = was.filter((w) => !now.some((n) => sameSong(n, w)))
      // Only the client's own rows are ever removed; DJ rows are never touched.
      const songIds = onList
        .filter((e) => e.source === 'client' && removed.some((r) => sameSong(r, e.song)))
        .map((e) => e.id)
      const actions: ApplyAction[] = []
      if (added.length) actions.push({ kind: 'add_songs', list, songs: added })
      if (songIds.length) actions.push({ kind: 'remove_client_songs', list, songIds })
      return actions.length ? actions : [{ kind: 'mark_seen' }]
    }
    default:
      return [{ kind: 'mark_seen' }]
  }
}

// The DJ has handled these questions (applied or dismissed): their current answer becomes
// the reviewed one, so they drop out of the diff. A cleared answer is removed.
export function recordSeen(applied: Answers, current: Answers, ids: string[]): Answers {
  const next: Answers = { ...applied }
  for (const id of ids) {
    if (Object.hasOwn(current, id)) next[id] = current[id]
    else delete next[id]
  }
  return next
}

const LIST_LABEL: Record<SongListKey, string> = { must_play: 'Must play', do_not_play: 'Do not play' }
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function describeAction(a: ApplyAction, ctx: ApplyContext): string {
  const title = (id: string) => ctx.items.find((i) => i.id === id)?.title ?? 'this moment'
  switch (a.kind) {
    case 'set_moment_song':
      return a.song ? `Sets the song on ${title(a.itemId)}` : `Clears the song on ${title(a.itemId)}`
    case 'set_moment_people':
      return a.people.length
        ? `Sets ${plural(a.people.length, 'person', 'people')} on ${title(a.itemId)}`
        : `Clears the people on ${title(a.itemId)}`
    case 'set_couple_people':
      return "Sets the couple's names"
    case 'set_couple_introduction':
      return 'Sets how to introduce the couple'
    case 'set_contact_name':
      return a.text ? 'Sets the contact name' : 'Clears the contact name'
    case 'set_contact_phone':
      return a.text ? 'Sets the contact phone number' : 'Clears the contact phone number'
    case 'add_songs':
      return `Adds ${plural(a.songs.length, 'song', 'songs')} to ${LIST_LABEL[a.list]}`
    case 'remove_client_songs':
      return `Removes ${plural(a.songIds.length, 'song', 'songs')} from ${LIST_LABEL[a.list]}`
    case 'mark_seen':
      return 'Marked as seen'
    case 'unplaceable':
      return a.reason
  }
}
