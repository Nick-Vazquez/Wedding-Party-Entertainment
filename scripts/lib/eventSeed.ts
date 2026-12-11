// Shared by scripts/seedEvent.ts and scripts/createDemoUser.ts. Runs on a raw pg
// client (the `postgres` role, bypasses RLS) and leaves transactions to the caller.
import type { Client } from 'pg'
import { faker } from '@faker-js/faker'
import { generateJoinCode } from '../../lib/domain/joinCode'

export type SeedArgv = { arg(name: string): string | undefined; flag(name: string): boolean }

export function readArgv(argv = process.argv): SeedArgv {
  return {
    arg: (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
    flag: (name) => argv.includes(`--${name}`),
  }
}

export type InsertedEvent = { id: string; name: string; join_code: string }

export async function insertEvent(client: Client, djUserId: string, name?: string): Promise<InsertedEvent> {
  const eventName = name ?? `${faker.company.catchPhraseAdjective()} ${faker.company.buzzNoun()} Trivia`
  const result = await client.query<InsertedEvent>(
    `insert into events (name, dj_user_id, join_code) values ($1, $2, $3) returning id, name, join_code`,
    [eventName, djUserId, generateJoinCode()]
  )
  return result.rows[0]
}

export type PopulatedCounts = { tables: number; guests: number; questions: number }

export async function populateEvent(
  client: Client,
  eventId: string,
  opts: { tables: number; questions: number }
): Promise<PopulatedCounts> {
  const tableIds: string[] = []
  for (let i = 0; i < opts.tables; i++) {
    const result = await client.query<{ id: string }>(
      `insert into tables (event_id, label) values ($1, $2) returning id`,
      [eventId, `Table ${i + 1}`]
    )
    tableIds.push(result.rows[0].id)
  }

  let guests = 0
  for (const tableId of tableIds) {
    const guestsAtTable = faker.number.int({ min: 4, max: 10 })
    for (let i = 0; i < guestsAtTable; i++) {
      await client.query(`insert into guests (event_id, name, table_id) values ($1, $2, $3)`, [
        eventId,
        faker.person.fullName(),
        tableId,
      ])
      guests++
    }
  }

  for (let order = 0; order < opts.questions; order++) {
    const choices = faker.helpers.uniqueArray(() => faker.word.words({ count: { min: 1, max: 3 } }), 4)
    const text = faker.lorem.sentence({ min: 6, max: 14 }).replace(/\.$/, '?')
    await client.query(
      `insert into questions (event_id, "order", text, choices, correct_choice_index) values ($1, $2, $3, $4::jsonb, $5)`,
      [eventId, order, text, JSON.stringify(choices), faker.number.int({ min: 0, max: 3 })]
    )
  }

  return { tables: tableIds.length, guests, questions: opts.questions }
}
