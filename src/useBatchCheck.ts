import { useEffect, useRef, useState } from 'react'
import * as Crypto from 'expo-crypto'
import { reuseBatchRecognition } from './batchRecognition'
import { identifyPhoto, unrecognizedPhoto, type BatchCheck } from './capture'

export type Resume = (choice: 'retry' | 'manual') => void

// Library and video imports are sequential. A connection problem pauses
// the current photo without discarding earlier results or uploading the next.
export function useBatchCheck() {
  const pending = useRef<AbortController | null>(null)
  const [resume, offer] = useState<Resume>()
  useEffect(() => () => pending.current?.abort(), [])
  function start(): BatchCheck {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    const { signal } = controller
    let manual = false
    offer(undefined)
    function decision() {
      return new Promise<'retry' | 'manual' | 'stop'>((resolve) => {
        const stop = () => resolve('stop')
        signal.addEventListener('abort', stop, { once: true })
        const proceed: Resume = (choice) => {
          signal.removeEventListener('abort', stop)
          if (!signal.aborted) offer(undefined)
          resolve(choice)
        }
        offer(() => proceed)
      })
    }
    const recognize: BatchCheck = async (original, size) => {
      while (!signal.aborted) {
        if (manual) return unrecognizedPhoto(original, size, 'service')
        const shot = await identifyPhoto(original, size, true, signal)
        if (signal.aborted) break
        if (shot.issue !== 'service') return shot
        const choice = await decision()
        if (choice === 'manual') {
          manual = true
          return shot
        }
      }
      throw new Error('Import cancelled')
    }
    return reuseBatchRecognition(recognize, () => Crypto.randomUUID(), signal)
  }
  function cancel() {
    pending.current?.abort()
    offer(undefined)
  }
  return { start, cancel, resume }
}
