'use client'

import { useCallback, useRef, type ComponentProps, type Ref } from 'react'
import { CircleX } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type ClearableInputProps = Omit<ComponentProps<typeof Input>, 'value' | 'defaultValue' | 'ref'> & {
  value: string
  onValueChange: (value: string) => void
  /** Names the field, e.g. "Clear song search". */
  clearLabel: string
  /** Runs after the value is emptied, e.g. to clear dependent search results. */
  onClear?: () => void
  /** Classes for the wrapper, which is the element that takes part in the parent's layout. */
  containerClassName?: string
  ref?: Ref<HTMLInputElement>
}

// S1: a trailing ⊗ empties the field and keeps focus (and the keyboard) in it.
export function ClearableInput({
  value,
  onValueChange,
  clearLabel,
  onClear,
  onChange,
  className,
  containerClassName,
  disabled,
  readOnly,
  ref,
  ...props
}: ClearableInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)

  const setRefs = useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref]
  )

  const showClear = value !== '' && !disabled && !readOnly

  return (
    <div data-slot="clearable-input" className={cn('relative w-full min-w-0', containerClassName)}>
      <Input
        ref={setRefs}
        value={value}
        disabled={disabled}
        readOnly={readOnly}
        onChange={(e) => {
          onChange?.(e)
          onValueChange(e.target.value)
        }}
        className={cn('h-11 pr-11 lg:h-8', className)}
        {...props}
      />
      {showClear && (
        <button
          type="button"
          aria-label={clearLabel}
          // S1: on touch, a tap would blur the input first, closing the keyboard and
          // firing a save-on-blur before the clear. Keep focus where it is.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            onValueChange('')
            onClear?.()
            inputRef.current?.focus()
          }}
          className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <CircleX aria-hidden className="size-5" />
        </button>
      )}
    </div>
  )
}
