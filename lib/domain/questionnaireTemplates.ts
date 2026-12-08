import type { z } from 'zod'
import type { PlanningTemplate } from './planningTemplates'
import { parseQuestions, questionnaireTemplateBodySchema, type Question } from './questionnaire'

export type QuestionnaireTemplateBody = z.infer<typeof questionnaireTemplateBodySchema>

type Base = { id: string; label: string; help?: string; required?: boolean }
const base = (b: Base) => ({ help: '', required: false, ...b })

const section = (id: string, label: string, help = ''): Question => ({ ...base({ id, label, help }), type: 'section' })
const momentSong = (id: string, momentKey: string, label: string): Question => ({
  ...base({ id, label }),
  type: 'moment_song',
  momentKey,
  allowNote: true,
})

export const STANDARD_WEDDING_QUESTIONNAIRE: PlanningTemplate<QuestionnaireTemplateBody> = {
  id: null,
  kind: 'questionnaire',
  name: 'Standard wedding',
  builtIn: true,
  body: {
    title: 'Plan your music',
    intro:
      "Help us make your night sound exactly right. Answer what you can, skip what you can't, and come back any time before you send it.",
    questions: [
      section('sec_about', 'About you', 'So we can say your names the way you like.'),
      {
        ...base({
          id: 'about_names',
          label: 'Your names',
          help: 'Add how each of you says your name, if it is not obvious.',
          required: true,
        }),
        type: 'people',
        target: { kind: 'couple' },
        roleHint: '',
      },
      {
        ...base({ id: 'about_intro', label: 'How should we introduce you?', help: 'For example: "Mr. and Mrs. Smith".' }),
        type: 'short_text',
        target: 'couple_introduction',
      },
      section('sec_entrance', 'Grand entrance'),
      {
        ...base({
          id: 'entrance_people',
          label: 'Who is in your grand entrance?',
          help: 'List them in the order they will walk in.',
        }),
        type: 'people',
        target: { kind: 'moment', momentKey: 'grand_entrance' },
        roleHint: 'maid of honor',
      },
      momentSong('entrance_song', 'grand_entrance', 'Grand entrance song'),
      section('sec_moments', 'Key moments'),
      {
        ...base({ id: 'toasts_people', label: 'Who is giving a toast?' }),
        type: 'people',
        target: { kind: 'moment', momentKey: 'toasts' },
        roleHint: 'best man',
      },
      momentSong('first_dance_song', 'first_dance', 'First dance song'),
      momentSong('parent_dance_1_song', 'parent_dance_1', 'First parent dance song'),
      momentSong('parent_dance_2_song', 'parent_dance_2', 'Second parent dance song'),
      momentSong('cake_cutting_song', 'cake_cutting', 'Cake cutting song'),
      momentSong('last_dance_song', 'last_dance', 'Last dance song'),
      section('sec_music', 'Music'),
      {
        ...base({ id: 'music_must_play', label: 'Songs we must hear', help: 'Anything you would be sad to miss.' }),
        type: 'song_list',
        target: 'must_play',
        max: 25,
      },
      {
        ...base({ id: 'music_do_not_play', label: 'Songs to never play', help: 'We will keep these off the playlist.' }),
        type: 'song_list',
        target: 'do_not_play',
        max: 25,
      },
      {
        ...base({ id: 'music_vibe', label: 'What kind of music do you love?', help: 'Pick as many as you like.' }),
        type: 'multi_choice',
        options: ['Classic hits', 'Top 40', 'Throwbacks', 'Latin', 'Hip-hop', 'Country', 'Rock'],
        allowOther: true,
      },
      { ...base({ id: 'music_other', label: 'Anything else we should know?' }), type: 'long_text' },
    ],
  },
}

// A template's questions get fresh ids on every apply, so a saved or built-in template
// can be applied to many events without ids colliding or leaking between them.
export function instantiateQuestions(raw: unknown[]): Question[] {
  return parseQuestions(raw).map((q) => ({ ...q, id: crypto.randomUUID() }))
}
