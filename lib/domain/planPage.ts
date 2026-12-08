import { buildDjFooter, type DjFooter, type DjProfile } from './djProfile'
import { formatEventDate, isValidTimeZone } from './eventTime'
import type { Answers, Question } from './questionnaire'

// What the token functions return for a live link (structurally lib/db PlanView).
export type PlanSource = {
  eventName: string
  startsAt: string | null
  timezone: string | null
  djFooter: DjProfile | null
  title: string
  intro: string
  questions: Question[]
  answers: Answers
  submitted: boolean
  locked: boolean
}

// Everything the couple's page may see. Only the local date leaves, never the start time.
export type PlanPage = {
  eventName: string
  eventDate: string | null
  djFooter: DjFooter | null
  title: string
  intro: string
  questions: Question[]
  answers: Answers
  submitted: boolean
  locked: boolean
}

export function toPlanPage(src: PlanSource): PlanPage {
  const dated = src.startsAt && src.timezone && isValidTimeZone(src.timezone) && !Number.isNaN(Date.parse(src.startsAt))
  return {
    eventName: src.eventName,
    eventDate: dated ? formatEventDate(src.startsAt!, src.timezone!) : null,
    // The SQL already drops the footer when the DJ hides it; links are re-validated here.
    djFooter: buildDjFooter(src.djFooter, true),
    title: src.title,
    intro: src.intro,
    questions: src.questions,
    answers: { ...src.answers }, // plain object: null-prototype maps can't cross to client components
    submitted: src.submitted,
    locked: src.locked,
  }
}
