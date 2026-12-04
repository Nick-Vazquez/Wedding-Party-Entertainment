'use client'

import { useEffect, useRef, useState } from 'react'
import {
  resolveCachedGuest,
  guestIdStorageKey,
  guestNameStorageKey,
  getInitials,
  type CachedGuest,
} from '@/lib/domain/guestIdentity'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'

type Match = { id: string; name: string }

export default function GuestGate({ eventCode }: { eventCode: string }) {
  const [guestName, setGuestName] = useState<string | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const linked = resolveCachedGuest(window.localStorage.getItem(guestIdStorageKey(eventCode)))
    if (linked.state === 'found') {
      setGuestName(linked.guest.guestName)
    } else {
      setGuestName(window.localStorage.getItem(guestNameStorageKey(eventCode)))
    }
    setHydrated(true)
  }, [eventCode])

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
    window.localStorage.removeItem(guestIdStorageKey(eventCode))
    window.localStorage.setItem(guestNameStorageKey(eventCode), name)
    setGuestName(name)
  }

  function linkMatch(match: Match) {
    const guest: CachedGuest = { guestId: match.id, guestName: match.name }
    window.localStorage.setItem(guestIdStorageKey(eventCode), JSON.stringify(guest))
    window.localStorage.setItem(guestNameStorageKey(eventCode), match.name)
    setGuestName(match.name)
  }

  function notMe() {
    window.localStorage.removeItem(guestIdStorageKey(eventCode))
    window.localStorage.removeItem(guestNameStorageKey(eventCode))
    setGuestName(null)
    setQuery('')
    setMatches([])
  }

  if (!hydrated) return null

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
