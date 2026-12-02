// Seeds a fully-populated event (event, tables, guests, questions) for local
// testing. Connects straight to Postgres with DATABASE_URL — this bypasses
// RLS as the `postgres` role, same blast radius as a service_role key, so it
// must never run against a production project.
import { Client } from 'pg'
import { faker } from '@faker-js/faker'
import dotenv from 'dotenv'
import { generateJoinCode } from '../lib/domain/joinCode'

function arg(name: string): string | undefined {
  const prefix = `--${name}=`
  const found = process.argv.find((a) => a.startsWith(prefix))
  return found?.slice(prefix.length)
}

// Which project gets seeded is determined entirely by which env file is
// loaded — point --env-file at whichever one holds the target project's
// DATABASE_URL (e.g. .env.local for remote, a separate .env.local.dev for a
// local `supabase start` instance).
const ENV_FILE = arg('env-file') ?? '.env.local'
dotenv.config({ path: ENV_FILE })

const TABLE_COUNT = Number(arg('tables') ?? 10)
const QUESTION_COUNT = Number(arg('questions') ?? 8)
const DJ_EMAIL = arg('dj-email')

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error('Missing DATABASE_URL (Project Settings -> Database -> Connection string -> Direct connection)')
  if (!DJ_EMAIL) throw new Error('Missing --dj-email=<email of an existing account you signed up through the app>')

  console.log(`Using ${ENV_FILE}`)
  const client = new Client({ connectionString: databaseUrl })
  await client.connect()

  try {
    const djUserId = await resolveDjUser(client, DJ_EMAIL)

    await client.query('begin')

    const eventName = `${faker.company.catchPhraseAdjective()} ${faker.company.buzzNoun()} Trivia`
    const joinCode = generateJoinCode()
    const eventResult = await client.query<{ id: string; name: string; join_code: string }>(
      `insert into events (name, dj_user_id, join_code) values ($1, $2, $3) returning id, name, join_code`,
      [eventName, djUserId, joinCode]
    )
    const event = eventResult.rows[0]

    const tableIds: string[] = []
    for (let i = 0; i < TABLE_COUNT; i++) {
      const result = await client.query<{ id: string }>(
        `insert into tables (event_id, label) values ($1, $2) returning id`,
        [event.id, `Table ${i + 1}`]
      )
      tableIds.push(result.rows[0].id)
    }

    let guestCount = 0
    for (const tableId of tableIds) {
      const guestsAtTable = faker.number.int({ min: 4, max: 10 })
      for (let i = 0; i < guestsAtTable; i++) {
        await client.query(`insert into guests (event_id, name, table_id) values ($1, $2, $3)`, [
          event.id,
          faker.person.fullName(),
          tableId,
        ])
        guestCount++
      }
    }

    for (let order = 0; order < QUESTION_COUNT; order++) {
      const choices = faker.helpers.uniqueArray(() => faker.word.words({ count: { min: 1, max: 3 } }), 4)
      const text = faker.lorem.sentence({ min: 6, max: 14 }).replace(/\.$/, '?')
      const correctChoiceIndex = faker.number.int({ min: 0, max: 3 })
      await client.query(
        `insert into questions (event_id, "order", text, choices, correct_choice_index) values ($1, $2, $3, $4::jsonb, $5)`,
        [event.id, order, text, JSON.stringify(choices), correctChoiceIndex]
      )
    }

    await client.query('commit')

    console.log('Seeded event:')
    console.log(`  name:       ${event.name}`)
    console.log(`  event id:   ${event.id}`)
    console.log(`  join code:  ${event.join_code}`)
    console.log(`  tables:     ${tableIds.length}`)
    console.log(`  guests:     ${guestCount}`)
    console.log(`  questions:  ${QUESTION_COUNT}`)
    console.log(`  dj user id: ${djUserId}`)
  } catch (err) {
    await client.query('rollback')
    throw err
  } finally {
    await client.end()
  }
}

async function resolveDjUser(client: Client, email: string): Promise<string> {
  const result = await client.query<{ id: string }>('select id from auth.users where email = $1', [email])
  const user = result.rows[0]
  if (!user) throw new Error(`No auth.users row for ${email} — sign up through the app's normal magic-link flow first`)
  return user.id
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
