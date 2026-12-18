import React, { useEffect, useState } from 'react'
import { View } from 'react-native'
import * as Crypto from 'expo-crypto'
import { checkLimit, openCheck, orderedChecks, type Session } from './checks'
import { findReference, guestPreview, isFindReference } from './guestChoices'
import { beforeGuestSignIn } from './service'
import { Action, Photo, Sheet, T, Tap, accent, center, muted, row, tile } from './ui'

// Only after consent, keep a short-lived list of public catalog choices through
// the reload. Never persist a session, guest text, photos, prices, IDs or URLs.
const slot = 'askcloset:continue-finds'
const lifetime = 10 * 60_000
function take() {
  try {
    const text = sessionStorage.getItem(slot)
    sessionStorage.removeItem(slot)
    if (!text || text.length > 512) return
    const { time, finds } = JSON.parse(text)
    const age = Date.now() - time
    if (
      !Number.isSafeInteger(time) ||
      age < 0 ||
      age > lifetime ||
      !Array.isArray(finds) ||
      !finds.length ||
      finds.length > checkLimit ||
      !finds.every(isFindReference)
    )
      return
    return finds as string[]
  } catch {
    // Temporary browser storage may be disabled.
  }
}

type Props = {
  guest: boolean
  reviewBeforeSignIn?: () => void
  session: Session
  setSession: React.Dispatch<React.SetStateAction<Session>>
}
export function GuestChecks({ guest, session, setSession, reviewBeforeSignIn }: Props) {
  const [prompt, setPrompt] = useState<{ finds: string[]; proceed: () => void }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const finds = take()
    if (guest || !finds) return
    const pieces = finds.map((key) => guestPreview(key, Crypto.randomUUID()))
    setSession((prev) =>
      pieces.reduce((next, piece) => openCheck(next, { check: { piece, original: '' } }), prev),
    )
  }, [guest, setSession])

  useEffect(() => {
    if (!guest) return
    // Reopen the current find first on screen, with other finds available
    // in Recent checks. Deduplicate by type and color before asking.
    const keys = orderedChecks(session).map(({ check }) => findReference(check.piece))
    const active = session.check && findReference(session.check.piece)
    const finds = Array.from(
      new Set([...keys.filter((k) => k !== active), active].filter(isFindReference)),
    )
    return beforeGuestSignIn((proceed) => {
      if (reviewBeforeSignIn) return reviewBeforeSignIn()
      take()
      if (!finds.length) return proceed()
      setFailed(false)
      setPrompt({ finds, proceed })
    })
  }, [guest, session, reviewBeforeSignIn])

  if (!prompt) return null
  function close() {
    setPrompt(undefined)
  }
  function signIn(keep: boolean) {
    if (!prompt) return
    if (keep) {
      try {
        sessionStorage.setItem(slot, JSON.stringify({ time: Date.now(), finds: prompt.finds }))
      } catch {
        setFailed(true)
        return
      }
    }
    close()
    prompt.proceed()
  }
  const n = prompt.finds.length
  return (
    <Sheet title={n === 1 ? 'Keep checking this find?' : 'Keep checking these finds?'} close={close}>
      <View style={[row, { gap: 8 }]}>
        {prompt.finds.map((key) => (
          <View
            key={key}
            style={[
              center,
              { flex: 1, maxWidth: 88, height: 86, padding: 7, borderRadius: 15, backgroundColor: tile },
            ]}
          >
            <Photo item={guestPreview(key)} />
          </View>
        ))}
        {n === 1 && (
          <T size={17} f="s" style={{ flex: 1, marginLeft: 6 }}>
            {guestPreview(prompt.finds[0]).name}
          </T>
        )}
      </View>
      <T color={muted} size={15} style={{ lineHeight: 22 }}>
        After sign-in, reopen {n === 1 ? 'the check' : 'all ' + n + ' checks'} with the item type and
        color only. Your guest wardrobe stays in this browser.
      </T>
      {failed && (
        <T color="#923050">
          This tab can’t keep your checks. You can still stay here or sign in without them.
        </T>
      )}
      <View style={{ gap: 9 }}>
        <Action label="Sign in and continue" on={() => signIn(true)} />
        <Action label="Stay as guest" secondary on={close} />
        <Tap label="Sign in without checks" on={() => signIn(false)} style={[center, { minHeight: 42 }]}>
          <T f="s" size={14} color={accent}>
            Sign in without {n === 1 ? 'this find' : 'these finds'}
          </T>
        </Tap>
      </View>
    </Sheet>
  )
}
