import { useEffect, useRef, useState } from 'react'
import { capture, captureFile, type Capture } from './capture'

type Handlers = {
  onStart: () => void
  onResult: (photo: Capture, url?: string) => void
  onError: (message: string) => void
}

// File drops, clipboard images and the camera share one cancellable request.
// The previous check stays in place until the new selection is ready.
export function useFindPhoto({ onStart, onResult, onError }: Handlers) {
  const request = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string>()
  useEffect(() => () => request.current?.abort(), [])

  function cancel() {
    request.current?.abort()
    request.current = null
    setBusy(false)
    setPreview(undefined)
  }

  async function pick(input: boolean | File, url?: string) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const active = () => !controller.signal.aborted
    const show = (uri: string) => {
      if (active()) setPreview(uri)
    }
    function start() {
      if (!active()) return
      setBusy(true)
      setPreview(undefined)
      onStart()
    }
    try {
      let shot: Capture | undefined
      if (typeof input === 'boolean') {
        shot = await capture(input, start, show, true, active, controller.signal)
      } else {
        start()
        shot = await captureFile(input, show, controller.signal)
      }
      if (shot && active()) onResult(shot, url)
    } catch (error) {
      if (active()) {
        onError(
          error instanceof Error && error.message.startsWith('Allow camera')
            ? error.message
            : 'Couldn’t open that photo. Try a JPEG or PNG.',
        )
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
        setPreview(undefined)
      }
    }
  }

  return { busy, preview, pick, cancel }
}
