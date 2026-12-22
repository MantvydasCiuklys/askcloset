import { useEffect, useRef, useState } from 'react'
import type { BatchPhoto } from './capture'
import { useBatchCheck } from './useBatchCheck'

export type PhotoTask = ReturnType<typeof usePhotoTask>

// The editor runs one cancellable photo request at a time. Its status,
// preview and error message are shared by every step that can start one.
export function usePhotoTask() {
  const batchCheck = useBatchCheck()
  const [preview, setPreview] = useState<string>()
  const [progress, setProgress] = useState<{ current: number; total: number; completed: BatchPhoto[] }>()
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const [busy, working] = useState('')
  const [error, warn] = useState('')
  const request = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => request.current?.abort(), [])

  // A cancelled or dismissed picker can still resolve. Ignore stale results
  // and stop a large library selection before the next image leaves the device.
  function begin() {
    warn('')
    request.current?.abort()
    const task = new AbortController()
    request.current = task
    return {
      signal: task.signal,
      current: () => active.current && request.current === task && !task.signal.aborted,
    }
  }
  function finish() {
    request.current = undefined
    setProgress(undefined)
    setPreview(undefined)
    working('')
  }
  // Leaves the progress in place so the caller can keep completed photos.
  function abort() {
    request.current?.abort()
    batchCheck.cancel()
  }
  return {
    active,
    batchCheck,
    busy,
    working,
    error,
    warn,
    preview,
    setPreview,
    progress,
    setProgress,
    begin,
    finish,
    abort,
  }
}
