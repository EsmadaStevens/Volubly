import { useEffect, useRef, useState } from 'react'
import { useWhispers } from '../hooks/useWhispers'
import { useNow } from '../hooks/useNow'
import { pendingInviteCount, whispersAllowed } from '../lib/whisperInbox'
import { LINK_WHISPERS, NEW_INVITE_ANNOUNCE, whispersLinkName } from '../lib/whisperCopy'
import type { AgeBandLabel } from '../types'

/**
 * The link itself. `pending` is the number of invites waiting for an answer: a number only, never a
 * name. `announcement` is read out politely by screen readers when it changes.
 */
export function WhispersLinkView({ pending, announcement = '' }: { pending: number; announcement?: string }) {
  return (
    <>
      <a
        href="#whispers"
        aria-label={whispersLinkName(pending)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-3 text-sm font-semibold text-spark"
      >
        {LINK_WHISPERS}
        {pending > 0 && (
          <span aria-hidden="true" className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-night">
            {pending}
          </span>
        )}
      </a>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  )
}

function Counted({ uid }: { uid: string }) {
  const { state } = useWhispers(uid)
  const now = useNow()
  const ready = state.status === 'ready'
  const pending = ready ? pendingInviteCount(state.data, uid, now) : 0

  // Announce only a rise in the count, and only after the list has loaded once: invites that were
  // already waiting when the screen opened are not "new".
  const before = useRef<number | null>(null)
  const [announcement, setAnnouncement] = useState('')
  useEffect(() => {
    if (!ready) return
    const last = before.current
    before.current = pending
    if (last === null) return
    setAnnouncement(pending > last ? NEW_INVITE_ANNOUNCE : '')
  }, [ready, pending])

  return <WhispersLinkView pending={pending} announcement={announcement} />
}

/**
 * The Home header link, with the number of pending invites. Accounts that may not use whispers
 * get no link and no whisper read: the check happens before any whisper hook is called.
 */
export default function WhispersLink({ uid, ageBand }: { uid: string; ageBand: AgeBandLabel }) {
  if (!whispersAllowed(ageBand)) return null
  return <Counted uid={uid} />
}
