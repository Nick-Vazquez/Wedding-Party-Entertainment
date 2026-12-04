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
  const isDisabled = disabled || revealedIndex !== undefined

  return (
    <div className={cn('grid gap-2', isDisplay ? 'grid-cols-1 gap-4' : 'grid-cols-1 sm:grid-cols-2')}>
      {choices.map((choice, index) => {
        const isRevealedCorrect = revealedIndex !== undefined && index === revealedIndex
        const isSelectedWrong = revealedIndex !== undefined && index === selectedIndex && index !== revealedIndex

        return (
          <Button
            key={index}
            variant={
              isRevealedCorrect ? 'default' : isSelectedWrong ? 'destructive' : index === selectedIndex ? 'secondary' : 'outline'
            }
            aria-pressed={index === selectedIndex}
            disabled={isDisabled}
            onClick={() => onSelect(index)}
            className={cn(
              'h-auto justify-start whitespace-normal text-left',
              isDisplay && 'py-4 text-xl',
              isRevealedCorrect && 'ring-2 ring-primary'
            )}
          >
            {choice}
          </Button>
        )
      })}
    </div>
  )
}
