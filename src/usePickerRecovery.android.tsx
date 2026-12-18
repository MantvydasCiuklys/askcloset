import React, { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { photoPicker } from './photoPicker'
import {
  hasPickerSheets,
  whenSheetsClose,
  type PickerMode,
  type RecoveredSelection,
  type UseApprovedSelection,
  type UsePickerRecovery,
} from './pickerRecovery'
import { Action, T, Sheet } from './ui'

const titles: Record<PickerMode, string> = {
  shopping: 'Resume your shopping check?',
  single: 'Resume adding an item?',
  batch: 'Resume your photo import?',
  flat: 'Resume your flat lay?',
  outfit: 'Resume your outfit scan?',
}

export const usePickerRecovery: UsePickerRecovery = (blocked, resume) => {
  const [selection, setSelection] = useState<RecoveredSelection>()
  const [approved, setApproved] = useState<RecoveredSelection>()
  const answered = useRef(false)
  useEffect(() => {
    if (blocked || selection) return
    let mounted = true
    function check() {
      if (hasPickerSheets() || AppState.currentState !== 'active') return
      void photoPicker.recover().then((offer) => {
        if (!mounted || !offer || hasPickerSheets() || AppState.currentState !== 'active') return
        answered.current = false
        setSelection(offer)
      })
    }
    check()
    const foreground = AppState.addEventListener('change', check)
    const closed = whenSheetsClose(check)
    return () => {
      mounted = false
      foreground.remove()
      closed()
    }
  }, [blocked, selection])

  function clear() {
    setApproved(undefined)
    setSelection(undefined)
  }
  useEffect(() => {
    if (!selection) return
    const timer = setTimeout(clear, Math.max(0, selection.expires - Date.now()))
    return () => {
      clearTimeout(timer)
      selection.discard()
    }
  }, [selection])

  function answer(send: boolean) {
    if (!selection || answered.current) return
    answered.current = true
    if (!send || blocked || Date.now() >= selection.expires) return clear()
    setApproved({
      ...selection,
      take(mode) {
        const result = selection.take(mode)
        clear()
        return result
      },
    })
    resume(selection.mode)
  }

  const count = selection?.count ?? 1
  return {
    shopping: approved?.mode === 'shopping' ? approved : undefined,
    wardrobe: approved?.mode !== 'shopping' ? approved : undefined,
    prompt:
      selection && !blocked && !approved ? (
        <Sheet title={titles[selection.mode]} close={() => answer(false)}>
          <T style={{ lineHeight: 22 }}>
            Android interrupted your selection. Send{' '}
            {count === 1 ? 'this photo' : `these ${count} photos`} to AskCloset for analysis? You’ll
            review the results before saving.
          </T>
          <Action label={count === 1 ? 'Send photo' : `Send ${count} photos`} on={() => answer(true)} />
          <Action label="Discard selection" secondary on={() => answer(false)} />
        </Sheet>
      ) : null,
  }
}

// A fresh editor may mount twice in development. Only the surviving mount
// should claim the approved selection and start the normal review flow.
export const useApprovedSelection: UseApprovedSelection = (selection, accept) => {
  useEffect(() => {
    if (!selection) return
    let active = true
    void Promise.resolve().then(() => {
      if (active) accept(selection)
    })
    return () => {
      active = false
    }
  }, [selection])
}
