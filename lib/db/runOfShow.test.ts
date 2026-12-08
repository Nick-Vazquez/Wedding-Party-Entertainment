import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { InvalidInputError } from '@/lib/domain/runOfShowInput'
import { updateItem, updatePlanning } from './runOfShow'

// Validation runs before any I/O, so a client that throws on use proves nothing was sent.
const client = new Proxy({}, {
  get: () => {
    throw new Error('client used')
  },
}) as unknown as SupabaseClient

describe('updatePlanning validation', () => {
  it('rejects an over-long introduction', async () => {
    await expect(
      updatePlanning(client, 'e', { couple: { people: [], introduction: 'x'.repeat(201) } })
    ).rejects.toBeInstanceOf(InvalidInputError)
  })
  it('rejects five couple people', async () => {
    const people = Array(5).fill({ name: 'A', phonetic: '' })
    await expect(updatePlanning(client, 'e', { couple: { people, introduction: '' } })).rejects.toBeInstanceOf(InvalidInputError)
  })
  it('rejects unknown keys', async () => {
    await expect(updatePlanning(client, 'e', { extra: 1 })).rejects.toBeInstanceOf(InvalidInputError)
  })
})

describe('updateItem validation', () => {
  it('rejects 31 people', async () => {
    const people = Array(31).fill({ name: 'A', phonetic: '', role: '', partner: '' })
    await expect(updateItem(client, 'e', 'i', { people })).rejects.toBeInstanceOf(InvalidInputError)
  })
  it('rejects momentKey', async () => {
    await expect(updateItem(client, 'e', 'i', { momentKey: 'x' } as never)).rejects.toBeInstanceOf(InvalidInputError)
  })
})
