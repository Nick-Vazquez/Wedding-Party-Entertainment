import type { Answer } from './questionnaire'

type SongLike = { title: string; artist: string }

const songText = (s: SongLike) => (s.artist ? `${s.title} - ${s.artist}` : s.title)

// One line of text for any of the five answer shapes. '' means "no answer":
// callers choose their own empty copy ("Nothing" in a diff, "No answer yet" on a row).
export function formatAnswer(a: Answer | undefined): string {
  if (a === undefined) return ''
  if (typeof a === 'string') return a.trim()
  if (Array.isArray(a)) {
    return (a as unknown[])
      .map((x) => {
        if (typeof x === 'string') return x
        const o = x as { name?: string; title?: string; artist?: string }
        return o.name !== undefined ? o.name : songText({ title: o.title ?? '', artist: o.artist ?? '' })
      })
      .filter((s) => s.trim() !== '')
      .join(', ')
  }
  return [a.song ? songText(a.song) : '', a.note.trim()].filter(Boolean).join(' - ')
}
