import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { catchUp, hasPendingSync } from './service'
import type { SaveActions } from './saveActions'
import type { Saving } from './useSaving'

type Options = {
  guest: boolean
  saving: Saving
  busy: boolean
  adopt: SaveActions['adoptAccountChanges']
}

const interval = 30000

// An installed app can stay open for days. Pick up what the owner changed on
// another device when they return to this one, before they edit an old copy.
export function useAccountUpdate({ guest, saving, busy, adopt }: Options) {
  const checked = useRef(Date.now())
  const quiet = useRef(true)
  useEffect(() => {
    saving.adopt.current = adopt
    quiet.current = !busy && !saving.issue
  })
  useEffect(() => {
    if (guest || Platform.OS !== 'web') return
    function update() {
      if (document.hidden || !quiet.current || hasPendingSync()) return
      if (Date.now() - checked.current < interval) return
      checked.current = Date.now()
      // Without a connection the wardrobe on screen stays usable.
      catchUp((next, combined) => saving.adopt.current(next, combined)).catch(() => {})
    }
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [guest])
}
