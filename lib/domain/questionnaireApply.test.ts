import { describe, expect, it } from 'vitest'
import type { Question } from './questionnaire'
import type { RunOfShowItem } from './runOfShow'
import type { EventSong } from './songLists'
import type { SongRef } from './songRef'
import { describeAction, diffAnswers, planApply, recordSeen, type Change } from './questionnaireApply'

const base = { help: '', required: false }
const song = (title: string): SongRef => ({
  title,
  artist: 'Artist',
  isrc: null,
  provider: null,
  providerTrackId: null,
  albumArtUrl: null,
})
const item = (id: string, momentKey: string | null, title: string) => ({ id, momentKey, title }) as RunOfShowItem
const row = (id: string, title: string, source: 'dj' | 'client', list: EventSong['list'] = 'do_not_play'): EventSong => ({
  id,
  list,
  song: song(title),
  note: null,
  source,
  position: 0,
})
const ctx = {
  items: [item('i1', 'first_dance', 'First dance'), item('i2', 'grand_entrance', 'Grand entrance')],
  songs: [] as EventSong[],
}
const chg = (before: Change['before'], after: Change['after']): Change => ({ questionId: 'q', label: 'L', before, after })

describe('diffAnswers', () => {
  const qs: Question[] = [
    { id: 'a', type: 'long_text', label: 'A', ...base },
    { id: 'b', type: 'long_text', label: 'B', ...base },
    { id: 'c', type: 'moment_song', label: 'C', momentKey: 'first_dance', allowNote: true, ...base },
    { id: 's', type: 'section', label: 'S', ...base },
  ]
  it('reports only changed ids', () => {
    const d = diffAnswers(qs, { a: 'x', b: 'y' }, { a: 'x', b: 'z' })
    expect(d).toEqual([{ questionId: 'b', label: 'B', before: 'y', after: 'z' }])
  })
  it('is key-order independent', () => {
    const d = diffAnswers(
      qs,
      { c: { song: song('X'), note: '' } },
      { c: { note: '', song: { artist: 'Artist', title: 'X', albumArtUrl: null, providerTrackId: null, provider: null, isrc: null } } },
    )
    expect(d).toEqual([])
  })
  it('ignores undefined vs empty', () => {
    expect(diffAnswers(qs, { a: '' }, {})).toEqual([])
    expect(diffAnswers(qs, {}, { c: { song: null, note: '' } })).toEqual([])
  })
  it('reports a cleared answer', () => {
    expect(diffAnswers(qs, { a: 'x' }, {})).toHaveLength(1)
  })
})

describe('planApply', () => {
  it('moment_song places on the matching item', () => {
    const q: Question = { id: 'q', type: 'moment_song', label: 'First dance', momentKey: 'first_dance', allowNote: true, ...base }
    expect(planApply(chg(undefined, { song: song('A'), note: 'n' }), q, ctx)).toEqual([
      { kind: 'set_moment_song', itemId: 'i1', song: song('A'), note: 'n' },
    ])
  })
  it('moment_song cleared sets null song', () => {
    const q: Question = { id: 'q', type: 'moment_song', label: 'First dance', momentKey: 'first_dance', allowNote: true, ...base }
    expect(planApply(chg({ song: song('A'), note: '' }, undefined), q, ctx)).toEqual([
      { kind: 'set_moment_song', itemId: 'i1', song: null, note: '' },
    ])
  })
  it('moment_song with no matching item is unplaceable', () => {
    const q: Question = { id: 'q', type: 'moment_song', label: 'Our cake song', momentKey: 'cake_cutting', allowNote: false, ...base }
    expect(planApply(chg(undefined, { song: song('A'), note: '' }), q, ctx)).toEqual([
      { kind: 'unplaceable', reason: "Can't place: no Cake cutting moment in the run of show" },
    ])
  })
  it('couple people keeps only name and phonetic', () => {
    const q: Question = { id: 'q', type: 'people', label: 'Names', target: { kind: 'couple' }, roleHint: '', ...base }
    const people = [{ name: 'Ann', phonetic: 'an', role: 'r', partner: 'p' }]
    expect(planApply(chg(undefined, people), q, ctx)).toEqual([
      { kind: 'set_couple_people', people: [{ name: 'Ann', phonetic: 'an' }] },
    ])
  })
  it('moment people maps to the item, or is unplaceable', () => {
    const people = [{ name: 'Ann', phonetic: '', role: '', partner: '' }]
    const q: Question = { id: 'q', type: 'people', label: 'Party', target: { kind: 'moment', momentKey: 'grand_entrance' }, roleHint: '', ...base }
    expect(planApply(chg(undefined, people), q, ctx)).toEqual([{ kind: 'set_moment_people', itemId: 'i2', people }])
    const q2: Question = { ...q, target: { kind: 'moment', momentKey: 'nope' } }
    expect(planApply(chg(undefined, people), q2, ctx)).toEqual([
      { kind: 'unplaceable', reason: "Can't place: no Nope moment in the run of show" },
    ])
    const q3: Question = { ...q, target: { kind: 'moment', momentKey: 'sparkle_time' } }
    expect(planApply(chg(undefined, people), q3, ctx)).toEqual([
      { kind: 'unplaceable', reason: "Can't place: no Sparkle time moment in the run of show" },
    ])
  })
  it('moment people cleared to none', () => {
    const q: Question = { id: 'q', type: 'people', label: 'Party', target: { kind: 'moment', momentKey: 'grand_entrance' }, roleHint: '', ...base }
    const p = { name: 'Ann', phonetic: '', role: '', partner: '' }
    const [a] = planApply(chg([p], undefined), q, ctx)
    expect(a).toEqual({ kind: 'set_moment_people', itemId: 'i2', people: [] })
    expect(describeAction(a, ctx)).toBe('Clears the people on Grand entrance')
  })
  it('couple_introduction short_text', () => {
    const q: Question = { id: 'q', type: 'short_text', label: 'Intro', target: 'couple_introduction', ...base }
    expect(planApply(chg(undefined, 'Hi'), q, ctx)).toEqual([{ kind: 'set_couple_introduction', text: 'Hi' }])
  })
  it('contact_name and contact_phone short_text set trimmed values, clear when emptied', () => {
    const name: Question = { id: 'q', type: 'short_text', label: 'Contact', target: 'contact_name', ...base }
    const phone: Question = { ...name, target: 'contact_phone' }
    const [n] = planApply(chg(undefined, ' Jo Planner '), name, ctx)
    expect(n).toEqual({ kind: 'set_contact_name', text: 'Jo Planner' })
    expect(describeAction(n, ctx)).toBe('Sets the contact name')
    const [p] = planApply(chg(undefined, ' 555-123-4567 '), phone, ctx)
    expect(p).toEqual({ kind: 'set_contact_phone', text: '555-123-4567' })
    expect(describeAction(p, ctx)).toBe('Sets the contact phone number')
    const [cleared] = planApply(chg('555-123-4567', ''), phone, ctx)
    expect(cleared).toEqual({ kind: 'set_contact_phone', text: '' })
    expect(describeAction(cleared, ctx)).toBe('Clears the contact phone number')
  })
  it('plain long_text and short_text mark seen', () => {
    const q: Question = { id: 'q', type: 'long_text', label: 'Story', ...base }
    expect(planApply(chg(undefined, 'x'), q, ctx)).toEqual([{ kind: 'mark_seen' }])
    const q2: Question = { id: 'q', type: 'short_text', label: 'S', target: 'none', ...base }
    expect(planApply(chg('a', 'b'), q2, ctx)).toEqual([{ kind: 'mark_seen' }])
  })
  it('both empty yields nothing', () => {
    const q: Question = { id: 'q', type: 'long_text', label: 'Story', ...base }
    expect(planApply(chg(undefined, ''), q, ctx)).toEqual([])
  })

  describe('song_list', () => {
    const q: Question = { id: 'q', type: 'song_list', label: 'DNP', target: 'do_not_play', max: null, ...base }
    it('adds new songs, skipping those already on the list from any source', () => {
      const c = { ...ctx, songs: [row('r1', 'Dup', 'dj')] }
      expect(planApply(chg(undefined, [song('Dup'), song('New')]), q, c)).toEqual([
        { kind: 'add_songs', list: 'do_not_play', songs: [song('New')] },
      ])
    })
    it('does not re-add a song already in before (DJ deleted an applied client song)', () => {
      expect(planApply(chg([song('Applied')], [song('Applied'), song('New')]), q, ctx)).toEqual([
        { kind: 'add_songs', list: 'do_not_play', songs: [song('New')] },
      ])
      expect(planApply(chg([song('Applied')], [song('Applied')]), q, ctx)).toEqual([{ kind: 'mark_seen' }])
    })
    it('dedupes within the same batch', () => {
      expect(planApply(chg(undefined, [song('Twice'), song('Twice')]), q, ctx)).toEqual([
        { kind: 'add_songs', list: 'do_not_play', songs: [song('Twice')] },
      ])
    })
    it('removes only client rows that match removed songs', () => {
      const c = {
        ...ctx,
        songs: [row('c1', 'Gone', 'client'), row('d1', 'Gone', 'dj'), row('c2', 'Kept', 'client'), row('m1', 'Gone', 'client', 'must_play')],
      }
      expect(planApply(chg([song('Gone'), song('Kept')], [song('Kept')]), q, c)).toEqual([
        { kind: 'remove_client_songs', list: 'do_not_play', songIds: ['c1'] },
      ])
    })
    it('emits both add and remove', () => {
      const c = { ...ctx, songs: [row('c1', 'Gone', 'client')] }
      expect(planApply(chg([song('Gone')], [song('New')]), q, c).map((a) => a.kind)).toEqual(['add_songs', 'remove_client_songs'])
    })
    it('target none marks seen', () => {
      expect(planApply(chg(undefined, [song('A')]), { ...q, target: 'none' }, ctx)).toEqual([{ kind: 'mark_seen' }])
    })
  })
})

describe('describeAction', () => {
  it('describes each action', () => {
    expect(describeAction({ kind: 'set_moment_song', itemId: 'i1', song: song('A'), note: '' }, ctx)).toBe('Sets the song on First dance')
    expect(describeAction({ kind: 'set_moment_song', itemId: 'i1', song: null, note: '' }, ctx)).toBe('Clears the song on First dance')
    const p = { name: 'a', phonetic: '', role: '', partner: '' }
    expect(describeAction({ kind: 'set_moment_people', itemId: 'i2', people: [p, p, p] }, ctx)).toBe('Sets 3 people on Grand entrance')
    expect(describeAction({ kind: 'set_moment_people', itemId: 'i2', people: [p] }, ctx)).toBe('Sets 1 person on Grand entrance')
    expect(describeAction({ kind: 'set_couple_people', people: [] }, ctx)).toBe("Sets the couple's names")
    expect(describeAction({ kind: 'set_couple_introduction', text: '' }, ctx)).toBe('Sets how to introduce the couple')
    expect(describeAction({ kind: 'add_songs', list: 'do_not_play', songs: [song('a'), song('b'), song('c')] }, ctx)).toBe('Adds 3 songs to Do not play')
    expect(describeAction({ kind: 'add_songs', list: 'must_play', songs: [song('a')] }, ctx)).toBe('Adds 1 song to Must play')
    expect(describeAction({ kind: 'remove_client_songs', list: 'do_not_play', songIds: ['x'] }, ctx)).toBe('Removes 1 song from Do not play')
    expect(describeAction({ kind: 'mark_seen' }, ctx)).toBe('Marked as seen')
    expect(describeAction({ kind: 'unplaceable', reason: 'why' }, ctx)).toBe('why')
  })
})

describe('recordSeen', () => {
  it('copies the current answer for the handled ids only, and drops cleared ones', () => {
    const applied = { a: 'old', b: 'keep', c: 'gone' }
    const current = { a: 'new', b: 'changed', d: 'added' }
    expect(recordSeen(applied, current, ['a', 'c', 'd'])).toEqual({ a: 'new', b: 'keep', d: 'added' })
    expect(applied).toEqual({ a: 'old', b: 'keep', c: 'gone' })
  })
})
