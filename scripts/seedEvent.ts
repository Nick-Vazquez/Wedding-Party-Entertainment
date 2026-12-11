// Seeds a fully-populated event (event, tables, guests, questions) for local
// testing. Connects straight to Postgres with DATABASE_URL — this bypasses
// RLS as the `postgres` role, same blast radius as a service_role key, so it
// must never run against a production project.
import { Client } from 'pg'
import dotenv from 'dotenv'
import { insertEvent, populateEvent, readArgv } from './lib/eventSeed'

const { arg } = readArgv()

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
    const event = await insertEvent(client, djUserId)
    const counts = await populateEvent(client, event.id, { tables: TABLE_COUNT, questions: QUESTION_COUNT })
    await client.query('commit')

    console.log('Seeded event:')
    console.log(`  name:       ${event.name}`)
    console.log(`  event id:   ${event.id}`)
    console.log(`  join code:  ${event.join_code}`)
    console.log(`  tables:     ${counts.tables}`)
    console.log(`  guests:     ${counts.guests}`)
    console.log(`  questions:  ${counts.questions}`)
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
