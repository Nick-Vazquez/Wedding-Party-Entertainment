export function AnswerTally({
  tally,
  size = 'default',
}: {
  tally: { label: string; hasAnswered: boolean }[]
  size?: 'default' | 'display'
}) {
  const isDisplay = size === 'display'
  const answered = tally.filter((t) => t.hasAnswered).length

  return (
    <div>
      <p className={isDisplay ? 'text-2xl font-medium' : 'text-sm font-medium'}>
        {answered} / {tally.length} tables have answered
      </p>
      <ul className={isDisplay ? 'mt-2 space-y-1 text-xl' : 'mt-1 space-y-0.5 text-sm text-muted-foreground'}>
        {tally.map((t) => (
          <li key={t.label}>
            {t.label}: {t.hasAnswered ? 'answered' : 'not yet'}
          </li>
        ))}
      </ul>
    </div>
  )
}
