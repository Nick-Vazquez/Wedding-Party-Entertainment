'use client'

import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { MAX_CODE_LENGTH, normalizeJoinCode, type JoinCodeStatus } from '@/lib/domain/joinCode'
import { JOIN_CODE_MESSAGES } from './joinCodeMessages'

export default function JoinCodeField({ eventId, currentCode }: { eventId: string; currentCode: string }) {
  const [value, setValue] = useState(currentCode)
  // Tagged with the code it answers, so a result for earlier typing is never shown.
  const [check, setCheck] = useState<{ code: string; status: JoinCodeStatus } | null>(null)
  const code = normalizeJoinCode(value)
  const changed = code !== '' && code !== currentCode

  useEffect(() => {
    if (!changed) return
    const timer = setTimeout(() => {
      fetch(`/api/dj/${eventId}/join-code?code=${encodeURIComponent(code)}`)
        .then((response) => (response.ok ? response.json() : null))
        .then(setCheck)
        // The save action checks again, so a failed lookup only loses the hint.
        .catch(() => setCheck(null))
    }, 300)
    return () => clearTimeout(timer)
  }, [eventId, code, changed])

  const status = changed && check?.code === code ? check.status : null
  const refused = status !== null && status !== 'available' && status !== 'own'

  return (
    <>
      <Label className="flex flex-col items-start gap-1">
        Join code
        <Input
          name="joinCode"
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase())}
          maxLength={MAX_CODE_LENGTH}
          autoComplete="off"
          spellCheck={false}
          required
        />
      </Label>
      <p role="status" className={`text-sm ${refused ? 'text-destructive' : 'text-muted-foreground'}`}>
        {status && JOIN_CODE_MESSAGES[status]}
      </p>
      <Button type="submit" disabled={!changed || refused} className="self-start">
        Save join code
      </Button>
    </>
  )
}
