const letter = (index: number) => String.fromCharCode(65 + index)

export function TableSplit({
  tableLabel,
  choices,
  counts,
  answer,
  myChoice,
}: {
  tableLabel: string
  choices: string[]
  counts: number[]
  answer: number | null
  myChoice: number | null
}) {
  return (
    <section aria-label={`${tableLabel} votes`} className="flex flex-col gap-1 text-sm">
      <h2 className="font-semibold">{tableLabel}</h2>
      <ul className="flex flex-col gap-1">
        {choices.map((choice, index) => (
          <li key={index} className="flex gap-2">
            <span className="text-muted-foreground">[{letter(index)}]</span>
            <span className="flex-1">{choice}</span>
            <span className="tabular-nums">{counts[index]}</span>
            <span className="w-24 text-muted-foreground">{myChoice === index ? '← your pick' : ''}</span>
          </li>
        ))}
      </ul>
      <p className="font-medium">Table&apos;s answer: {answer === null ? 'none yet' : letter(answer)}</p>
    </section>
  )
}
