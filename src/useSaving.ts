import { useEffect, useRef, useState, type RefObject } from 'react'
import { AppState, Platform, type ScrollView } from 'react-native'
import { usePageExitWarning } from './SaveRecovery'
import { SaveError, hasPendingSync, hasVolatileEdits, persist, retrySync } from './service'
import type { Data } from './stylist'

export type SaveIssue = SaveError['kind'] | 'retrying'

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
  async function store(next: Data, retry = false, removedPhotos: string[] = []) {
    const current = ++saveAttempt.current
    try {
      if (retry) {
        setIssue('retrying')
        await retrySync(next)
      } else {
        await persist(next, removedPhotos)
      }
      if (current === saveAttempt.current) setIssue(undefined)
      return current === saveAttempt.current && !hasPendingSync()
    } catch (error) {
      if (current === saveAttempt.current) {
        const problem = error instanceof SaveError ? error.kind : 'local'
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
      window.addEventListener('online', reconnect)
      return () => window.removeEventListener('online', reconnect)
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reconnect()
    })
    return () => sub.remove()
  }, [issue, data])
  return { issue, setIssue, safeExit, saveAttempt, store }
}
export type Saving = ReturnType<typeof useSaving>
