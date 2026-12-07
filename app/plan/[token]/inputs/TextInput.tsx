'use client'

import { Input } from '@/components/ui/input'

type Props = {
  labelledBy: string
  value: string
  maxLength: number
  multiline?: boolean
  onChange: (value: string) => void
}

export function TextInput({ labelledBy, value, maxLength, multiline = false, onChange }: Props) {
  if (multiline) {
    return (
      <textarea
        aria-labelledby={labelledBy}
        value={value}
        maxLength={maxLength}
        rows={4}
        className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }
  return (
    <Input
      aria-labelledby={labelledBy}
      value={value}
      maxLength={maxLength}
      className="h-10"
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
