import { describe, expect, it } from 'vitest'
import { formatAnswer } from './answerFormat'

const song = (title: string, artist: string) => ({
  title,
  artist,
  isrc: null,
  provider: null,
  providerTrackId: null,
  albumArtUrl: null,
})
const person = (name: string) => ({ name, phonetic: '', role: '', partner: '' })

describe('formatAnswer', () => {
  it('is empty for no answer', () => {
    expect(formatAnswer(undefined)).toBe('')
  })

  it('text and single choice: the trimmed string', () => {
    expect(formatAnswer('  No line dances ')).toBe('No line dances')
    expect(formatAnswer('')).toBe('')
  })

  it('multiple choice: joined options', () => {
    expect(formatAnswer(['Rock', 'Soul'])).toBe('Rock, Soul')
    expect(formatAnswer([])).toBe('')
  })

  it('song list: title - artist, joined', () => {
    expect(formatAnswer([song('Shout', 'The Isley Brothers'), song('Lover', 'Taylor Swift')])).toBe(
      'Shout - The Isley Brothers, Lover - Taylor Swift'
    )
  })

  it('moment song: song and note', () => {
    expect(formatAnswer({ song: song('Perfect', 'Ed Sheeran'), note: 'Acoustic' })).toBe('Perfect - Ed Sheeran - Acoustic')
    expect(formatAnswer({ song: song('Perfect', 'Ed Sheeran'), note: '' })).toBe('Perfect - Ed Sheeran')
    expect(formatAnswer({ song: null, note: 'Surprise us' })).toBe('Surprise us')
    expect(formatAnswer({ song: null, note: '' })).toBe('')
  })

  it('people: names, skipping blanks', () => {
    expect(formatAnswer([person('Sam Okafor'), person('Ana Ruiz')])).toBe('Sam Okafor, Ana Ruiz')
    expect(formatAnswer([person('')])).toBe('')
  })
})
