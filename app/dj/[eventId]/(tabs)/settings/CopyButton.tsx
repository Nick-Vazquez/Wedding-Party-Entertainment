'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'

export default function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={label}
      onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => {})}
    >
      {copied ? 'Copied' : 'Copy'}
    </Button>
  )
}
