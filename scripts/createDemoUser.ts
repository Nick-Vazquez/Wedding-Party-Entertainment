// Creates a ready-to-share DJ account for one lead: a confirmed auth user with a
// password, a business profile, and one event (populated with fake data, or
// blank with --blank). One account per lead, so leads never see each other's
// changes and a lead changing the password only locks out themselves.
//
//   npm run demo:user -- --email=lead@acme.com [--password=...] [--business="Acme DJs"]
//                        [--event-name="..."] [--blank] [--tables=10] [--questions=8]
//                        [--env-file=.env.local]
//
// Omit --password to get a generated one (keeps it out of shell history).
// Needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY (to create the auth user)
// and DATABASE_URL (to seed). Both bypass RLS: point --env-file at the right project.
import { randomBytes } from 'node:crypto'
import { Client } from 'pg'
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import { MIN_PASSWORD_LENGTH } from '../lib/domain/authForms'
import { insertEvent, populateEvent, readArgv, type PopulatedCounts } from './lib/eventSeed'

const { arg, flag } = readArgv()
const ENV_FILE = arg('env-file') ?? '.env.local'
dotenv.config({ path: ENV_FILE })

function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name} in ${ENV_FILE}`)
  return value
}

async function main() {
  const email = arg('email')?.trim().toLowerCase()
  if (!email) throw new Error('Missing --email=<the address the lead will sign in with>')
  const password = arg('password') ?? randomBytes(12).toString('base64url')
  if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`--password must be at least ${MIN_PASSWORD_LENGTH} characters`)
  const blank = flag('blank')

  const supabase = createClient(required('NEXT_PUBLIC_SUPABASE_URL'), required('SUPABASE_SECRET_KEY'), {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const db = new Client({ connectionString: required('DATABASE_URL') })

  console.log(`Using ${ENV_FILE} (${process.env.NEXT_PUBLIC_SUPABASE_URL})`)

  const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw new Error(`Could not create ${email}: ${error.message}`)
  const userId = data.user.id

  await db.connect()
  let event: Awaited<ReturnType<typeof insertEvent>>
  let counts: PopulatedCounts | undefined
  try {
    await db.query('begin')
    await db.query(`insert into dj_profiles (dj_user_id, business_name) values ($1, $2)`, [
      userId,
      arg('business') ?? 'Demo DJ Co.',
    ])
    event = await insertEvent(db, userId, arg('event-name') ?? (blank ? 'My first event' : undefined))
    if (!blank) {
      counts = await populateEvent(db, event.id, {
        tables: Number(arg('tables') ?? 10),
        questions: Number(arg('questions') ?? 8),
      })
    }
    await db.query('commit')
  } catch (err) {
    await db.query('rollback')
    // Don't leave a half-made account behind; rerunning with the same email should just work.
    await supabase.auth.admin.deleteUser(userId)
    throw err
  } finally {
    await db.end()
  }

  console.log('Demo account ready:')
  console.log(`  email:      ${email}`)
  console.log(`  password:   ${password}`)
  console.log(`  event:      ${event.name} (join code ${event.join_code})`)
  if (counts) console.log(`  seeded:     ${counts.tables} tables, ${counts.guests} guests, ${counts.questions} questions`)
  else console.log('  seeded:     blank event')
  console.log(`  user id:    ${userId}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
