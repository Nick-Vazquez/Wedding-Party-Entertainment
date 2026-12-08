import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fingerprintAnswer } from '@/lib/domain/questionnaireApply'
import type { Question } from '@/lib/domain/questionnaire'

const m = vi.hoisted(() => ({
  getQuestionnaire: vi.fn(),
  markApplied: vi.fn(),
  listRunOfShow: vi.fn(),
  updateItem: vi.fn(),
  updatePlanning: vi.fn(),
  getPlanning: vi.fn(),
  listEventSongs: vi.fn(),
  addEventSong: vi.fn(),
  removeEventSong: vi.fn(),
}))
vi.mock('./questionnaires', () => ({ getQuestionnaire: m.getQuestionnaire, markApplied: m.markApplied }))
vi.mock('./runOfShow', () => ({
  listRunOfShow: m.listRunOfShow,
  updateItem: m.updateItem,
  updatePlanning: m.updatePlanning,
  getPlanning: m.getPlanning,
}))
vi.mock('./eventSongs', () => ({
  listEventSongs: m.listEventSongs,
  addEventSong: m.addEventSong,
  removeEventSong: m.removeEventSong,
}))

import { applyQuestions, MarkFailedError } from './questionnaireApply'

const db = {} as SupabaseClient
const song = (title: string) => ({ title, artist: 'A', isrc: null, provider: null, providerTrackId: null, albumArtUrl: null })
const base = { help: '', required: false }
const questions = [
  { ...base, id: 'dance', type: 'moment_song', label: 'Dance', momentKey: 'first_dance', allowNote: false },
  { ...base, id: 'intro', type: 'short_text', label: 'Intro', target: 'couple_introduction' },
  { ...base, id: 'dnp', type: 'song_list', label: 'DNP', target: 'do_not_play', max: null },
  { ...base, id: 'exit', type: 'moment_song', label: 'Exit', momentKey: 'last_dance', allowNote: false },
  { ...base, id: 'cname', type: 'short_text', label: 'Contact', target: 'contact_name' },
  { ...base, id: 'cphone', type: 'short_text', label: 'Phone', target: 'contact_phone' },
] as Question[]

const item = { id: 'item1', title: 'First dance', momentKey: 'first_dance' }

function setup(over: { answers?: Record<string, unknown>; applied?: Record<string, unknown>; songs?: unknown[] }) {
  m.getQuestionnaire.mockResolvedValue({
    questions,
    answers: over.answers ?? {},
    appliedAnswers: over.applied ?? {},
  })
  m.listRunOfShow.mockResolvedValue([item])
  m.listEventSongs.mockResolvedValue(over.songs ?? [])
}
const req = (id: string, answer: unknown) => ({ questionId: id, fingerprint: fingerprintAnswer(answer as never) })

beforeEach(() => {
  vi.resetAllMocks()
  m.updateItem.mockResolvedValue({ id: 'item1' })
  m.getPlanning.mockResolvedValue({ couple: { people: [], introduction: '' } })
  m.addEventSong.mockResolvedValue({ id: 's' })
})

describe('applyQuestions', () => {
  it('one failing question does not stop the others, which are marked', async () => {
    const dance = { song: song('Perfect'), note: '' }
    setup({ answers: { dance, intro: 'Mr. and Mrs.' }, applied: { exit: 'x' } })
    m.updatePlanning.mockRejectedValue(new Error('boom'))
    const r = await applyQuestions(db, 'e', [req('dance', dance), req('intro', 'Mr. and Mrs.')])
    expect(r).toMatchObject({ applied: ['dance'], failed: [{ questionId: 'intro', reason: 'boom' }] })
    expect(m.markApplied).toHaveBeenCalledWith(db, 'e', { exit: 'x', dance })
  })

  it('writes contact name and phone to planning', async () => {
    setup({ answers: { cname: 'Jo', cphone: '(555) 123-4567' } })
    const r = await applyQuestions(db, 'e', [req('cname', 'Jo'), req('cphone', '(555) 123-4567')])
    expect(r).toMatchObject({ applied: ['cname', 'cphone'], failed: [] })
    expect(m.updatePlanning.mock.calls.map((c) => c[2])).toEqual([{ contactName: 'Jo' }, { contactPhone: '(555) 123-4567' }])
  })

  it('an invalid phone fails that question only and leaves it pending', async () => {
    setup({ answers: { cname: 'Jo', cphone: 'call me' } })
    const r = await applyQuestions(db, 'e', [req('cname', 'Jo'), req('cphone', 'call me')])
    expect(r).toMatchObject({ applied: ['cname'], failed: [{ questionId: 'cphone', reason: 'Not a valid phone number' }] })
    expect(m.updatePlanning).toHaveBeenCalledTimes(1)
    expect(m.markApplied).toHaveBeenCalledWith(db, 'e', { cname: 'Jo' })
  })

  it('a removed answer deletes its key from applied_answers', async () => {
    setup({ answers: {}, applied: { intro: 'Old', dnp: [song('Shout')] } })
    const r = await applyQuestions(db, 'e', [req('intro', undefined)])
    expect(r).toMatchObject({ applied: ['intro'] })
    expect(m.markApplied.mock.calls[0][2]).not.toHaveProperty('intro')
    expect(m.markApplied.mock.calls[0][2]).toHaveProperty('dnp')
  })

  it('unplaceable questions are reported and never marked', async () => {
    const exit = { song: song('Bye'), note: '' }
    setup({ answers: { exit } })
    const r = await applyQuestions(db, 'e', [req('exit', exit)])
    expect(r).toMatchObject({ applied: [], unplaceable: ['exit'] })
    expect(m.markApplied).not.toHaveBeenCalled()
  })

  it('a fingerprint mismatch goes to changed: not applied, not marked', async () => {
    setup({ answers: { intro: 'Newer' } })
    const r = await applyQuestions(db, 'e', [req('intro', 'What the DJ saw')])
    expect(r).toMatchObject({ applied: [], changed: ['intro'] })
    expect(m.updatePlanning).not.toHaveBeenCalled()
    expect(m.markApplied).not.toHaveBeenCalled()
  })

  it('a vanished run-of-show item (null update) fails the question and leaves it pending', async () => {
    const dance = { song: song('Perfect'), note: '' }
    setup({ answers: { dance } })
    m.updateItem.mockResolvedValue(null)
    const r = await applyQuestions(db, 'e', [req('dance', dance)])
    expect(r).toMatchObject({ applied: [], failed: [{ questionId: 'dance' }] })
    expect(m.markApplied).not.toHaveBeenCalled()
  })

  it('never removes dj-source songs', async () => {
    const shout = song('Shout')
    setup({
      applied: { dnp: [shout] },
      answers: { dnp: [] },
      songs: [
        { id: 'dj1', list: 'do_not_play', song: shout, note: null, source: 'dj', position: 0 },
        { id: 'c1', list: 'do_not_play', song: song('Shout'), note: null, source: 'client', position: 1 },
      ],
    })
    await applyQuestions(db, 'e', [req('dnp', [])])
    expect(m.removeEventSong.mock.calls.map((c) => c[2])).toEqual(['c1'])
  })

  it('unknown ids are returned, nothing runs', async () => {
    setup({})
    expect(await applyQuestions(db, 'e', [{ questionId: 'nope', fingerprint: 'x' }])).toEqual({ unknown: ['nope'] })
  })

  it('a markApplied failure surfaces as MarkFailedError', async () => {
    setup({ answers: { intro: 'Hi' } })
    m.markApplied.mockRejectedValue(new Error('db'))
    await expect(applyQuestions(db, 'e', [req('intro', 'Hi')])).rejects.toBeInstanceOf(MarkFailedError)
  })
})
