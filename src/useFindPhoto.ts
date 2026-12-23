import { useEffect, useRef, useState } from 'react'
import {
  canCrop,
  capture,
  captureFile,
  correctOrientation,
  identifyPhoto,
  type Capture,
} from './capture'
import type { RecoveredSelection } from './pickerRecovery'
import { useApprovedSelection } from './usePickerRecovery'

type Handlers = {
  recovered?: RecoveredSelection
  onStart: () => void
  onResult: (photo: Capture, url?: string) => void
  onError: (message: string) => void
}

// File drops, clipboard images and the camera share one cancellable request.
// The previous check stays in place until the new selection is ready.
export function useFindPhoto({ onStart, onResult, onError, recovered }: Handlers) {
  const request = useRef<AbortController | null>(null)
  const [task, setTask] = useState<'photo' | 'turn'>()
  const [preview, setPreview] = useState<string>()
  useEffect(() => () => request.current?.abort(), [])
  useApprovedSelection(recovered, (selection) => void run(false, undefined, selection))

  function cancel() {
    request.current?.abort()
    request.current = null
    setTask(undefined)
    setPreview(undefined)
  }

  async function run(
    input:
      | boolean
      | File
      | { source: Capture; done: (photo: Capture, refreshed: boolean) => void }
      | { again: Capture },
    url?: string,
    selection?: RecoveredSelection,
  ) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const active = () => !controller.signal.aborted
    const show = (uri: string) => {
      if (active()) setPreview(uri)
    }
    function start() {
      if (!active()) return
      setTask('photo')
      setPreview(undefined)
      onStart()
    }
    try {
      if (typeof input === 'object' && 'source' in input) {
        setTask('turn')
        setPreview(input.source.cutout)
        onStart()
        const result = await correctOrientation(input.source, controller.signal, show, {
          background: input.source.piece.photo !== input.source.cutout,
        })
        if (active()) input.done(result.shot, result.refreshed)
        return
      }
      let shot: Capture | undefined
      if (typeof input === 'boolean') {
        shot = await capture(input, start, show, true, active, controller.signal, 'shopping', selection)
      } else if ('again' in input) {
        if (!canCrop(input.again)) return
        start()
        show(input.again.original)
        shot = await identifyPhoto(input.again.original, input.again.size, true, controller.signal)
      } else {
        start()
        shot = await captureFile(input, show, controller.signal)
      }
      if (shot && active()) onResult(shot, url)
    } catch (error) {
      if (active()) {
        onError(
          typeof input === 'object' && 'source' in input
            ? 'Couldn’t turn that photo. Try the rotation control in Crop.'
            : error instanceof Error && error.message.startsWith('Allow camera')
              ? error.message
              : 'Couldn’t open that photo. Try a JPEG or PNG.',
        )
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        setTask(undefined)
        setPreview(undefined)
      }
    }
  }

  return {
    busy: !!task,
    rotating: task === 'turn',
    preview,
    pick: (input: boolean | File, url?: string) => run(input, url),
    again: (photo: Capture, url?: string) => run({ again: photo }, url),
    turn: (source: Capture, done: (photo: Capture, refreshed: boolean) => void) => run({ source, done }),
    cancel,
  }
}
