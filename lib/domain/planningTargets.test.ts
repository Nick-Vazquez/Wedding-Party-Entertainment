import { describe, expect, it } from 'vitest'
import { changeTarget, targetKey } from './planningTargets'

const song = { title: 'Shout', artist: 'X', isrc: null, provider: null, providerTrackId: null, albumArtUrl: null }

describe('changeTarget', () => {
  it('moment song and moment people land on the run-of-show item', () => {
    expect(changeTarget('q', [{ kind: 'set_moment_song', itemId: 'i1', song, note: '' }])).toEqual({
      tab: 'run-of-show',
      key: 'item:i1',
    })
    expect(changeTarget('q', [{ kind: 'set_moment_people', itemId: 'i2', people: [] }])).toEqual({
      tab: 'run-of-show',
      key: targetKey.item('i2'),
    })
  })

  it('couple names and introduction land on the couple details', () => {
    expect(changeTarget('q', [{ kind: 'set_couple_people', people: [] }])).toEqual({ tab: 'run-of-show', key: 'couple' })
    expect(changeTarget('q', [{ kind: 'set_couple_introduction', text: 'hi' }])).toEqual({ tab: 'run-of-show', key: 'couple' })
  })

  it('song list changes land on the list, whichever action comes first', () => {
    expect(changeTarget('q', [{ kind: 'add_songs', list: 'must_play', songs: [song] }])).toEqual({
      tab: 'songs',
      key: 'songs:must_play',
    })
    expect(changeTarget('q', [{ kind: 'remove_client_songs', list: 'do_not_play', songIds: ['s'] }])).toEqual({
      tab: 'songs',
      key: 'songs:do_not_play',
    })
  })

  it('seen-only, unplaceable and empty plans point at the question', () => {
    expect(changeTarget('q1', [{ kind: 'mark_seen' }])).toEqual({ tab: 'questionnaire', key: 'question:q1' })
    expect(changeTarget('q2', [{ kind: 'unplaceable', reason: 'no moment' }])).toEqual({
      tab: 'questionnaire',
      key: 'question:q2',
    })
    expect(changeTarget('q3', [])).toEqual({ tab: 'questionnaire', key: 'question:q3' })
  })
})
