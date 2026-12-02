// Seeds a fully-populated event (DJ user, event, tables, guests, questions)
// for local testing. Requires SUPABASE_SERVICE_ROLE_KEY — this bypasses RLS,
// so it must never run against a production project.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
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
// NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (e.g. .env.local for
// remote, a separate .env.local.dev for a local `supabase start` instance).
const ENV_FILE = arg('env-file') ?? '.env.local'
dotenv.config({ path: ENV_FILE })

const TABLE_COUNT = Number(arg('tables') ?? 10)
const QUESTION_COUNT = Number(arg('questions') ?? 8)
const DJ_EMAIL = arg('dj-email')

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL')
  if (!serviceKey) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY (service_role key from Supabase project settings)')

  console.log(`Using ${ENV_FILE} -> ${url}`)
  const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })

  const djUserId = await resolveDjUser(supabase, DJ_EMAIL)

  const eventName = `${faker.company.catchPhraseAdjective()} ${faker.company.buzzNoun()} Trivia`
  const joinCode = generateJoinCode()
  const { data: event, error: eventError } = await supabase
    .from('events')
    .insert({ name: eventName, dj_user_id: djUserId, join_code: joinCode })
    .select('id, name, join_code')
    .single()
  if (eventError) throw eventError

  const tableRows = Array.from({ length: TABLE_COUNT }, (_, i) => ({
    event_id: event.id,
    label: `Table ${i + 1}`,
  }))
  const { data: tables, error: tablesError } = await supabase.from('tables').insert(tableRows).select('id')
  if (tablesError) throw tablesError

  const guestRows = tables.flatMap((table) => {
    const guestCount = faker.number.int({ min: 4, max: 10 })
    return Array.from({ length: guestCount }, () => ({
      event_id: event.id,
      name: faker.person.fullName(),
      table_id: table.id,
    }))
  })
  const { error: guestsError } = await supabase.from('guests').insert(guestRows)
  if (guestsError) throw guestsError

  const questionRows = Array.from({ length: QUESTION_COUNT }, (_, order) => {
    const choices = faker.helpers.uniqueArray(() => faker.word.words({ count: { min: 1, max: 3 } }), 4)
    return {
      event_id: event.id,
      order,
      text: faker.lorem.sentence({ min: 6, max: 14 }).replace(/\.$/, '?'),
      choices,
      correct_choice_index: faker.number.int({ min: 0, max: 3 }),
    }
  })
  const { error: questionsError } = await supabase.from('questions').insert(questionRows)
  if (questionsError) throw questionsError

  console.log('Seeded event:')
  console.log(`  name:       ${event.name}`)
  console.log(`  event id:   ${event.id}`)
  console.log(`  join code:  ${event.join_code}`)
  console.log(`  tables:     ${tables.length}`)
  console.log(`  guests:     ${guestRows.length}`)
  console.log(`  questions:  ${questionRows.length}`)
  console.log(`  dj user id: ${djUserId}`)
}

async function resolveDjUser(supabase: SupabaseClient, email: string | undefined): Promise<string> {
  if (email) {
    const { data, error } = await supabase.auth.admin.listUsers()
    if (error) throw error
    const existing = data.users.find((u) => u.email === email)
    if (existing) return existing.id
  }

  const newEmail = email ?? faker.internet.email({ provider: 'seed.local' })
  const { data, error } = await supabase.auth.admin.createUser({
    email: newEmail,
    email_confirm: true,
    password: faker.internet.password({ length: 20 }),
  })
  if (error) throw error
  console.log(`Created DJ user: ${newEmail}`)
  return data.user.id
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
