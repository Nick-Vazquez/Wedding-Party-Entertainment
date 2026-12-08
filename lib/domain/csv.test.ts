import { describe, expect, it } from 'vitest'
import { csvCell, csvFileName, toCsv } from './csv'
import type { ExportRow } from './songExport'

const HEADER = '\uFEFFsection,order,moment,planned_time,title,artist,isrc,note,source\r\n'

describe('csvCell', () => {
  it('quotes commas, quotes and line breaks (RFC 4180)', () => {
    expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"')
    expect(csvCell('a\rb')).toBe('"a\rb"')
  })

  it.each(['=SUM(A1)', '+1', '-', '@cmd', '\tx', '＝1', '＋1', '－1', '＠cmd'])('prefixes formula trigger %j', (value) => {
    expect(csvCell(value)).toBe(`'${value}`)
  })

  it('prefixes before quoting', () => {
    expect(csvCell('\rx')).toBe(`"'\rx"`)
    expect(csvCell('\n=1')).toBe(`"'\n=1"`)
    expect(csvCell('=HYPERLINK("u","l")')).toBe(`"'=HYPERLINK(""u"",""l"")"`)
  })

  it('leaves plain values alone', () => {
    expect(csvCell('Mr. Brightside')).toBe('Mr. Brightside')
    expect(csvCell('a = b')).toBe('a = b')
    expect(csvCell(3)).toBe('3')
    expect(csvCell(null)).toBe('')
  })
})

describe('toCsv', () => {
  it('is only the BOM and header when there are no rows', () => {
    expect(toCsv([])).toBe(HEADER)
  })

  it('writes columns in header order with CRLF endings', () => {
    const row: ExportRow = {
      section: 'run_of_show',
      order: 1,
      moment: 'First dance',
      plannedTime: '7:30 PM',
      song: {
        title: 'At Last',
        artist: 'Etta James',
        isrc: 'USMC16046323',
        provider: null,
        providerTrackId: null,
        albumArtUrl: null,
      },
      note: 'fade, early',
      source: 'dj',
    }
    expect(toCsv([row])).toBe(
      `${HEADER}run_of_show,1,First dance,7:30 PM,At Last,Etta James,USMC16046323,"fade, early",dj\r\n`,
    )
  })
})

describe('csvFileName', () => {
  it('keeps only safe ASCII in the fallback and percent-encodes the real name', () => {
    const { ascii, utf8 } = csvFileName('Priya & Dev: 2027 💍')
    expect(ascii).toBe('Priya-Dev-2027-songs.csv')
    expect(decodeURIComponent(utf8)).toBe('Priya & Dev: 2027 💍-songs.csv')
  })

  it('encodes characters that would break the header', () => {
    const { ascii, utf8 } = csvFileName(`a"b'c(d)*\r\ne`)
    expect(ascii).toMatch(/^[A-Za-z0-9._-]+$/)
    expect(utf8).toMatch(/^[A-Za-z0-9._~!%-]+$/)
  })

  it('folds accents in the fallback', () => {
    expect(csvFileName('Zoë & André').ascii).toBe('Zoe-Andre-songs.csv')
  })

  it.each(['', '💍', ' .. '])('falls back to songs.csv for %j', (name) => {
    expect(csvFileName(name).ascii).toBe('songs.csv')
  })
})
