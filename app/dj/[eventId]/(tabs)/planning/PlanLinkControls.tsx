'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { createLink, setLock, turnOffLink } from './planLinkActions'

type Props = {
  eventId: string
  exists: boolean // a questionnaire row exists (locking needs one)
  linkActive: boolean
  tokenCreatedAt: string | null
  locked: boolean
}

// UTC keeps server and client renders identical.
const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export function PlanLinkControls(props: Props) {
  const { eventId } = props
  const [linkActive, setLinkActive] = React.useState(props.linkActive)
  const [createdAt, setCreatedAt] = React.useState(props.tokenCreatedAt)
  const [locked, setLocked] = React.useState(props.locked)
  const [exists, setExists] = React.useState(props.exists)
  // Held in memory only: the server keeps just a hash, so a reload loses it for good.
  const [url, setUrl] = React.useState<string | null>(null)
  const [confirmRegenerate, setConfirmRegenerate] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function run(fn: () => Promise<void>, message: string) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch {
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  const create = () =>
    run(async () => {
      const res = await createLink(eventId)
      setUrl(res.url)
      setCopied(false)
      setLinkActive(true)
      setExists(true)
      setCreatedAt(new Date().toISOString())
      setConfirmRegenerate(false)
    }, 'Could not create the link.')

  const turnOff = () =>
    run(async () => {
      await turnOffLink(eventId)
      setLinkActive(false)
      setUrl(null)
      setCreatedAt(null)
      setConfirmRegenerate(false)
    }, 'Could not turn off the link.')

  const toggleLock = () =>
    run(async () => {
      await setLock(eventId, !locked)
      setLocked(!locked)
    }, 'Could not change the lock.')

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {!linkActive ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">No link is active. Create one to send to the couple.</p>
          <Button type="button" size="sm" className="self-start" disabled={busy} onClick={() => void create()}>
            Create link
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {url ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span data-testid="plan-url" className="min-w-0 font-mono text-sm break-all">
                  {url}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => {})}
                >
                  Copy link
                </Button>
                {copied && <span role="status" className="text-xs text-muted-foreground">Copied</span>}
              </div>
              <p className="text-xs text-muted-foreground">Copy it now. For security this link is shown only once.</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Link created{createdAt ? ` ${formatDate(createdAt)}` : ''}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setConfirmRegenerate(true)}
            >
              Regenerate link
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void turnOff()}>
              Turn off link
            </Button>
          </div>
          {confirmRegenerate && (
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
              <span>The old link will stop working.</span>
              <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => void create()}>
                Regenerate
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirmRegenerate(false)}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}

      {exists && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void toggleLock()}>
            {locked ? 'Unlock questionnaire' : 'Lock questionnaire'}
          </Button>
          <span className="text-xs text-muted-foreground">
            {locked ? 'Locked: the couple can no longer change their answers.' : 'The couple can edit their answers.'}
          </span>
        </div>
      )}
    </div>
  )
}
