import { CheckIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

export function ChoiceButtons({
  choices,
  selectedIndex,
  revealedIndex,
  disabled,
  onSelect,
  size = 'default',
}: {
  choices: string[]
  selectedIndex: number | null
  revealedIndex?: number
  disabled?: boolean
  onSelect: (index: number) => void
  size?: 'default' | 'display'
}) {
  const isDisplay = size === 'display'
  const revealed = revealedIndex !== undefined
  const isDisabled = disabled || revealed

  return (
    <div className={cn('grid gap-2', isDisplay ? 'grid-cols-1 gap-4' : 'grid-cols-1 sm:grid-cols-2')}>
      {choices.map((choice, index) => {
        const selected = index === selectedIndex
        const correct = revealed && index === revealedIndex
        const wrong = revealed && selected && !correct

        return (
          <Button
            key={index}
            variant={correct || (selected && !revealed) ? 'default' : wrong ? 'destructive' : 'outline'}
            aria-pressed={selected}
            // aria-disabled instead of the disabled attribute: it locks the choice without
            // the primitive's disabled fade, which would dim the revealed answer too.
            disabled={isDisabled}
            focusableWhenDisabled
            onClick={() => onSelect(index)}
            className={cn(
              'h-auto min-h-12 justify-between gap-3 px-4 py-3 text-left text-base whitespace-normal data-disabled:pointer-events-none',
              isDisplay && 'py-4 text-xl',
              wrong && 'ring-2 ring-destructive',
              revealed && !correct && !wrong && 'text-muted-foreground'
            )}
          >
            {choice}
            {correct && <CheckIcon aria-hidden className="size-5" />}
            {wrong && <XIcon aria-hidden className="size-5" />}
          </Button>
        )
      })}
    </div>
  )
}
