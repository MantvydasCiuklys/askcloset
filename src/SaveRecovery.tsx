import React, { useEffect, useRef, useState } from 'react'
import { Platform, View } from 'react-native'
import { Action, Sheet, T, muted } from './ui'
import { reloadCloud } from './service'

// Browser tab close/reload can't wait for an asynchronous save. Limit this
// warning to edits that aren't durable here, even if the cloud is offline.
export function usePageExitWarning(risk: boolean) {
  const confirmed = useRef(false)
  useEffect(() => {
    if (!risk || Platform.OS !== 'web') return
    function warn(event: BeforeUnloadEvent) {
      if (confirmed.current) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [risk])
  // The user already confirmed the risk in the app. Avoid another browser
  // prompt on the provider's redirect, but restore protection if it fails.
  return async (leave: () => Promise<void>) => {
    confirmed.current = true
    try {
      await leave()
    } catch (error) {
      confirmed.current = false
      throw error
    }
  }
}

type Decision = { close: () => void; retry: () => Promise<boolean>; signOut?: () => void }

export function UnsavedWardrobe({ close, retry, signOut }: Decision) {
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const cancel = () => {
    if (!saving) close()
  }
  const tryAgain = async () => {
    if (saving) return
    setSaving(true)
    setFailed(false)
    try {
      if (await retry()) return close()
      setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }
  return (
    <Sheet title="Unsaved changes" close={cancel} width={430}>
      <T color={muted} style={{ lineHeight: 22 }}>
        {signOut
          ? 'Your latest changes aren’t saved on this device. Try saving again before you sign out.'
          : 'Save your latest changes before opening account settings. If this device is full, free up some storage first.'}
      </T>
      {failed && (
        <View accessibilityLiveRegion="polite">
          <T size={14} color="#923050">
            Still unable to save. Check that this browser can store data and has space available.
          </T>
        </View>
      )}
      <Action
        label={saving ? 'Saving…' : 'Try saving again'}
        disabled={saving}
        on={() => void tryAgain()}
      />
      <Action
        label={signOut ? 'Stay signed in' : 'Back to profile'}
        secondary
        disabled={saving}
        on={cancel}
      />
      {signOut && <Action label="Sign out anyway" danger secondary disabled={saving} on={signOut} />}
    </Sheet>
  )
}

export function AccountCopy({ close }: { close: () => void }) {
  const [status, update] = useState<'busy' | 'error'>()
  const busy = status === 'busy'
  const load = async () => {
    if (busy) return
    update('busy')
    try {
      await reloadCloud()
    } catch {
      update('error')
    }
  }
  return (
    <Sheet
      title="Load the account copy?"
      close={() => {
        if (!busy) close()
      }}
      width={430}
    >
      <T color={muted} style={{ lineHeight: 22 }}>
        Another device or tab changed your wardrobe. Loading the account copy discards unsynced changes
        on this device, including any new outfits or photos.
      </T>
      {status === 'error' && (
        <View accessibilityLiveRegion="polite">
          <T size={14} color="#923050">
            Couldn’t load the account copy. Check your connection and any other open tabs.
          </T>
        </View>
      )}
      <Action label="Keep my changes" disabled={busy} on={close} />
      <Action
        label={busy ? 'Loading…' : 'Discard and reload'}
        disabled={busy}
        danger
        secondary
        on={() => void load()}
      />
    </Sheet>
  )
}
