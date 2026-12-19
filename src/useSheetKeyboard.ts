import { type RefObject, useEffect, useRef, useState } from 'react'
import {
  Keyboard,
  Platform,
  TextInput,
  type KeyboardEvent,
  type ScrollView,
  type View,
} from 'react-native'
import { compactKeyboard, fieldOffset } from './fieldKeyboard'

// KeyboardAvoidingView (iOS) or window resizing (Android) handles the
// keyboard inset. Fit the active form into the space that's actually left.
export function useSheetKeyboard(
  scroll: { ref: RefObject<ScrollView | null>; y: number },
  width: number,
  height: number,
) {
  const [compact, collapse] = useState<'body' | 'footer'>()
  const footerRef = useRef<View>(null)
  const schedule = useRef<() => void>(() => {})
  useEffect(() => {
    if (Platform.OS === 'web') return
    let frame: number | undefined
    let generation = 0
    let keyboard = Keyboard.metrics()
    function reveal() {
      if (!keyboard) return
      const version = ++generation
      if (frame !== undefined) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = undefined
        const pane = scroll.ref.current
        const view = pane?.getNativeScrollRef()
        const field = TextInput.State.currentlyFocusedInput()
        if (!pane || !view || !field || !keyboard) return
        const current = () => generation === version && field === TextInput.State.currentlyFocusedInput()
        const tight = compactKeyboard(width, height, keyboard)
        // measureLayout succeeds only for descendants. Ignore fields in
        // nested dialogs and never take down the footer while it has focus.
        field.measureLayout(view, (_, top, __, size) => {
          if (!current()) return
          collapse(tight ? 'body' : undefined)
          view.measureInWindow((_, __, ___, available) => {
            if (!current()) return
            const y = fieldOffset(scroll.y, available, top, size)
            if (Math.abs(y - scroll.y) > 0.5) pane.scrollTo({ y, animated: false })
          })
        })
        if (footerRef.current) {
          field.measureLayout(footerRef.current, () => {
            if (current()) collapse(tight ? 'footer' : undefined)
          })
        }
      })
    }
    function update(event: KeyboardEvent) {
      keyboard = event.endCoordinates
      reveal()
    }
    function hide() {
      generation++
      keyboard = undefined
      collapse(undefined)
    }
    schedule.current = reveal
    if (!keyboard) hide()
    else reveal()
    const shown = Keyboard.addListener('keyboardDidShow', update)
    const hidden = Keyboard.addListener('keyboardDidHide', hide)
    return () => {
      generation++
      if (frame !== undefined) cancelAnimationFrame(frame)
      shown.remove()
      hidden.remove()
    }
  }, [width, height, scroll])
  return {
    compact: !!compact,
    hideFooter: compact === 'body',
    footerRef,
    reveal: Platform.OS === 'web' ? undefined : () => schedule.current(),
  }
}
