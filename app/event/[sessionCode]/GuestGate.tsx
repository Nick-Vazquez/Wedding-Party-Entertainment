'use client'

import { useEffect, useRef, useState } from 'react'
import { getInitials } from '@/lib/domain/guestIdentity'
import { useDeviceState } from '@/components/useDeviceState'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'

type Match = { id: string; name: string }

export default function GuestGate({ eventId, eventCode }: { eventId: string; eventCode: string }) {
  const { state, update } = useDeviceState(eventId, eventCode)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (query.trim().length < 2) {
      setMatches([])
      return
    }
    debounceRef.current = setTimeout(() => {
      fetch(`/api/guests/search?eventCode=${encodeURIComponent(eventCode)}&q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((data) => setMatches(data.matches ?? []))
        .catch(() => setMatches([]))
    }, 250)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, eventCode])

  function continueAsTyped() {
    const name = query.trim()
    if (!name) return
    update({ guestId: null, guestName: name })
  }

  function linkMatch(match: Match) {
    update({ guestId: match.id, guestName: match.name })
  }

  function notMe() {
    update({ guestId: null, guestName: null })
    setQuery('')
    setMatches([])
  }

  if (!state) return null
  const { guestName } = state

  return (
    <>
      {guestName && (
        <div className="flex justify-end">
          <Popover>
            <PopoverTrigger className="rounded-full">
              <Avatar size="sm">
                <AvatarFallback>{getInitials(guestName)}</AvatarFallback>
              </Avatar>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-auto">
              <p className="text-sm">{guestName}</p>
              <Button variant="ghost" size="sm" onClick={notMe} className="self-start px-0">
                Not you?
              </Button>
            </PopoverContent>
          </Popover>
        </div>
      )}

      <Dialog open={!guestName} modal disablePointerDismissal onOpenChange={() => {}}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Welcome!</DialogTitle>
            <DialogDescription>Enter your name to get started.</DialogDescription>
          </DialogHeader>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type your name" autoFocus />
          {matches.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-xs text-muted-foreground">Is this you?</p>
              {matches.map((m) => (
                <Button
                  key={m.id}
                  variant="ghost"
                  onClick={() => linkMatch(m)}
                  className="h-auto justify-start px-2 py-1 text-left"
                >
                  {m.name}
                </Button>
              ))}
            </div>
          )}
          <Button onClick={continueAsTyped} disabled={!query.trim()} className="self-start">
            Continue
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}
