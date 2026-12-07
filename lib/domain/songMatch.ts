import type { SongRef } from './songRef'

const FEAT_GROUP = /\s*[([]\s*(?:feat|ft)\b\.?[^)\]]*[)\]]/gi
const FEAT_TAIL = /\s+(?:feat|ft)\b\.?\s.*$/i
const TRAILING_GROUP = /\s*(?:\([^()]*\)|\[[^[\]]*\])\s*$/
const DASH_SUFFIX = /\s+-\s+.*$/

// Strips a pattern only if something remains, so "(Untitled)" survives.
function strip(s: string, re: RegExp): string {
  const out = s.replace(re, '')
  return out.trim() ? out : s
}

export function normalizeSongText(s: string): string {
  let t = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  t = strip(t, FEAT_GROUP)
  t = strip(t, FEAT_TAIL)
  for (let prev = ''; prev !== t; ) {
    prev = t
    t = strip(strip(t, TRAILING_GROUP), DASH_SUFFIX)
  }
  return t.replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim()
}

// Any tier matching is enough: same ISRC, same provider track, or same
// normalized title + artist. Tiers never veto each other, because one recording
// is often released under several ISRCs (single, album, remaster).
export function sameSong(a: SongRef, b: SongRef): boolean {
  if (a.isrc && b.isrc && a.isrc.toUpperCase() === b.isrc.toUpperCase()) return true
  if (
    a.provider && a.providerTrackId && a.provider === b.provider &&
    a.providerTrackId === b.providerTrackId
  ) {
    return true
  }
  return (
    normalizeSongText(a.title) === normalizeSongText(b.title) &&
    normalizeSongText(a.artist) === normalizeSongText(b.artist)
  )
}

export function findDuplicate(list: SongRef[], song: SongRef): SongRef | null {
  return list.find((s) => sameSong(s, song)) ?? null
}
