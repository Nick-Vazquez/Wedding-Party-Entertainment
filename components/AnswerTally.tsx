import { CheckIcon, XIcon } from 'lucide-react'
import { tableName, type AnsweredTally } from '@/lib/domain/answeredTally'
import { cn } from '@/lib/utils'

// D4/S16: answered tables as avatars. After the reveal each carries a ✓/✗ badge on a
// semantic token, and the result is in the accessible name, never colour alone.
export function AnswerTally({ tally, size = 'default' }: { tally: AnsweredTally; size?: 'default' | 'display' }) {
  const isDisplay = size === 'display'

  return (
    <div>
      <p className={isDisplay ? 'text-2xl font-medium' : 'text-sm font-medium'}>
        {tally.answered.length} / {tally.total} tables answered
      </p>
      {tally.answered.length > 0 && (
        <ul aria-label="Answered tables" className={cn('flex flex-wrap', isDisplay ? 'mt-4 gap-4' : 'mt-2 gap-2')}>
          {tally.answered.map((t) => {
            const result = t.correct === null ? 'answered' : t.correct ? 'correct' : 'incorrect'
            return (
              <li key={t.label} aria-label={`${tableName(t.label)}, ${result}`} title={t.label} className="relative">
                <span
                  aria-hidden
                  className={cn(
                    'grid place-items-center rounded-full bg-secondary font-semibold text-secondary-foreground ring-1 ring-border',
                    isDisplay ? 'size-20 text-2xl' : 'size-10 text-sm'
                  )}
                >
                  {t.avatar}
                </span>
                {t.correct !== null && (
                  <span
                    aria-hidden
                    className={cn(
                      'absolute -right-1 -bottom-1 grid place-items-center rounded-full ring-2 ring-background',
                      t.correct ? 'bg-success text-success-foreground' : 'bg-destructive text-destructive-foreground',
                      isDisplay ? 'size-8 [&_svg]:size-5' : 'size-5 [&_svg]:size-3'
                    )}
                  >
                    {t.correct ? <CheckIcon strokeWidth={3} /> : <XIcon strokeWidth={3} />}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
