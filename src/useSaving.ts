import { useEffect, useRef, useState, type RefObject } from 'react'
import { AppState, Platform, type ScrollView } from 'react-native'
import { usePageExitWarning } from './SaveRecovery'
import { SaveError, catchUp, hasPendingSync, hasVolatileEdits, persist, retrySync } from './service'
import type { Data } from './stylist'

export type SaveIssue = SaveError['kind'] | 'retrying'

const retryDelays = [5, 15, 60, 300]

type Options = {
  initial: Data
  data: Data
  clearNotice: () => void
  scroller: RefObject<ScrollView | null>
}

export function useSaving({ initial, data, clearNotice, scroller }: Options) {
  const [issue, setIssue] = useState<SaveIssue>()
  const safeExit = usePageExitWarning(
    issue === 'tab' || issue === 'local' || (issue === 'retrying' && hasVolatileEdits()),
  )
  const saveAttempt = useRef(0)
  const failures = useRef(0)
  // Shows what another device saved. The latest render sets it.
  const adopt = useRef<(next: Data, combined: boolean) => void>(() => {})
  async function store(next: Data, retry = false, removedPhotos: string[] = []) {
    const current = ++saveAttempt.current
    try {
      if (retry) {
        setIssue('retrying')
        await retrySync(next)
      } else {
        await persist(next, removedPhotos)
      }
      if (current === saveAttempt.current) {
        failures.current = 0
        setIssue(undefined)
      }
      return current === saveAttempt.current && !hasPendingSync()
    } catch (error) {
      if (current === saveAttempt.current) {
        let problem: SaveError['kind'] = error instanceof SaveError ? error.kind : 'local'
        if (problem === 'conflict') {
          try {
            if (await catchUp((merged, combined) => adopt.current(merged, combined))) return false
          } catch {
            problem = 'sync'
          }
          if (current !== saveAttempt.current) return false
        }
        setIssue(problem)
        if (problem === 'tab') {
          clearNotice()
          scroller.current?.scrollTo({ y: 0, animated: false })
        }
      }
      return false
    }
  }
  useEffect(() => {
    if (hasPendingSync()) void store(initial, true)
  }, [initial])
  useEffect(() => {
    if (issue !== 'sync' && issue !== 'cleanup') return
    const reconnect = () => {
      void store(data, true)
    }
    if (Platform.OS === 'web') {
      // A weak signal can drop one save without the browser ever going offline.
      const wait = retryDelays[Math.min(failures.current++, retryDelays.length - 1)]
      const timer = setTimeout(reconnect, wait * 1000)
      window.addEventListener('online', reconnect)
      return () => {
        clearTimeout(timer)
        window.removeEventListener('online', reconnect)
      }
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reconnect()
    })
    return () => sub.remove()
  }, [issue, data])
  return { issue, setIssue, safeExit, saveAttempt, store, adopt }
}
export type Saving = ReturnType<typeof useSaving>
