import type { ExportRow } from './songExport'

const HEADER = ['section', 'order', 'moment', 'planned_time', 'title', 'artist', 'isrc', 'note', 'source']

export function csvCell(value: string | number | null): string {
  let cell = value === null ? '' : String(value)
  // Spreadsheets run these as formulas, and titles and notes come from guests and couples.
  if (/^[=+\-@＝＋－＠\t\r\n]/.test(cell)) cell = `'${cell}`
  return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell
}

export function toCsv(rows: ExportRow[]): string {
  const lines = [
    HEADER,
    ...rows.map((r) => [
      r.section,
      r.order,
      r.moment,
      r.plannedTime,
      r.song.title,
      r.song.artist,
      r.song.isrc,
      r.note,
      r.source,
    ]),
  ]
  // The BOM makes Excel read the file as UTF-8.
  return '\uFEFF' + lines.map((line) => line.map(csvCell).join(',') + '\r\n').join('')
}

// For Content-Disposition: `ascii` goes in filename="…", `utf8` (already
// percent-encoded) in filename*=UTF-8''…
export function csvFileName(eventName: string): { ascii: string; utf8: string } {
  const safe = eventName
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  const name = eventName.trim()
  return {
    ascii: safe ? `${safe}-songs.csv` : 'songs.csv',
    // encodeURIComponent leaves ' ( ) * bare, which filename* does not allow.
    utf8: encodeURIComponent(name ? `${name}-songs.csv` : 'songs.csv').replace(
      /['()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    ),
  }
}
