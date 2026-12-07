export type LocalDateTime = { date: string; time: string } // 'YYYY-MM-DD', 'HH:mm'

const DAY_MS = 24 * 60 * 60 * 1000

export function isValidTimeZone(timeZone: string): boolean {
  // Newer Intl also accepts fixed offsets like '+01:00', which aren't IANA names.
  if (!/^[A-Za-z]/.test(timeZone)) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

export function utcToZoned(instant: string | number, timeZone: string): LocalDateTime {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(new Date(instant))
      .map((p) => [p.type, p.value])
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

// Wall-clock reading expressed as if it were UTC.
function wallMs({ date, time }: LocalDateTime): number {
  return Date.parse(`${date}T${time}:00Z`)
}

// A local time skipped by DST shifts forward; a repeated one takes the earlier instant.
export function zonedToUtc(date: string, time: string, timeZone: string): string {
  const wall = wallMs({ date, time })
  const offsetAt = (ms: number) => wallMs(utcToZoned(ms, timeZone)) - ms
  const before = offsetAt(wall - DAY_MS)
  const after = offsetAt(wall + DAY_MS)

  const matches = [wall - before, wall - after].filter((ms) => ms + offsetAt(ms) === wall)
  return new Date(matches.length ? Math.min(...matches) : wall - before).toISOString()
}

function isRealDateTime({ date, time }: LocalDateTime): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return false
  const ms = wallMs({ date, time })
  // Round-trip catches rollovers such as 30 February.
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(`${date}T${time}`)
}

export function parseEventStart(input: LocalDateTime & { timezone: string }):
  | { startsAt: string; timezone: string }
  | { startsAt: null; timezone: null } {
  const { date, time, timezone } = input
  if (!date && !time) return { startsAt: null, timezone: null }
  if (!date || !time) throw new Error('Set both a date and a start time, or neither.')
  if (!isValidTimeZone(timezone)) throw new Error(`Unknown timezone: "${timezone}".`)
  if (!isRealDateTime({ date, time })) throw new Error('Invalid date or time.')
  return { startsAt: zonedToUtc(date, time, timezone), timezone }
}

export function formatEventStart(startsAt: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(startsAt))
}

// Date only, in the event's zone: for pages that must not reveal the start time.
export function formatEventDate(startsAt: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(startsAt))
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(total / 86400)
  const hours = Math.floor(total / 3600) % 24
  const minutes = Math.floor(total / 60) % 60
  return `${days ? `${days}d ` : ''}${hours}h ${minutes}m ${total % 60}s`
}

// Minutes after midnight of the event local start, or null when the event has no start.
export function localStartMinutes(startsAt: string | null, timeZone: string | null): number | null {
  if (!startsAt || !timeZone || !isValidTimeZone(timeZone)) return null
  const [h, m] = utcToZoned(startsAt, timeZone).time.split(':').map(Number)
  return h * 60 + m
}
