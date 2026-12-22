import { useCallback, useLayoutEffect, useRef } from 'react'
import { Platform, type View } from 'react-native'

type Action = { undo?: () => void; hold: (paused: boolean) => void }

function modal() {
  return document.querySelector('[aria-modal="true"],[role="dialog"],dialog[open]')
}

function editing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest('input,textarea,select,[role="textbox"],[role="combobox"]'))
  )
}

// The button stays in ordinary tab order. Only lend the page Undo while this
// particular change is visible, leaving editors and modal shortcuts alone.
export function useUndoShortcut(notice?: Action, run = notice?.undo) {
  const button = useRef<View>(null)
  const prior = useRef<Element | null>(null)
  const reversible = !!notice?.undo
  const activate = useCallback(() => {
    if (!run) return
    if (
      Platform.OS === 'web' &&
      button.current instanceof HTMLElement &&
      document.activeElement === button.current
    ) {
      const previous = prior.current
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body || modal()) return
        if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
        if (document.activeElement === document.body)
          document.querySelector<HTMLElement>('nav [aria-pressed="true"]')?.focus()
      })
    }
    run()
  }, [run])

  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !notice || !run || !(button.current instanceof HTMLElement)) return
    const control = button.current
    const { hold } = notice
    prior.current = document.activeElement
    let hovered = false
    let focused = control === document.activeElement
    const pause = () => hold(hovered || focused)
    function focus(event: FocusEvent) {
      focused = event.type === 'focus'
      if (focused && event.relatedTarget instanceof HTMLElement) prior.current = event.relatedTarget
      pause()
    }
    function hover(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      hovered = event.type === 'pointerenter'
      pause()
    }
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || modal()) return
      if (event.key === 'Tab') return pause()
      if (
        !reversible ||
        event.key.toLowerCase() !== 'z' ||
        event.ctrlKey === event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        event.repeat ||
        editing(event.target) ||
        editing(document.activeElement)
      )
        return
      event.preventDefault()
      activate()
    }

    if (reversible) control.setAttribute('aria-keyshortcuts', 'Control+Z Meta+Z')
    control.addEventListener('focus', focus)
    control.addEventListener('blur', focus)
    control.addEventListener('pointerenter', hover)
    control.addEventListener('pointerleave', hover)
    window.addEventListener('keydown', keydown)
    return () => {
      control.removeEventListener('focus', focus)
      control.removeEventListener('blur', focus)
      control.removeEventListener('pointerenter', hover)
      control.removeEventListener('pointerleave', hover)
      window.removeEventListener('keydown', keydown)
      if (hovered || focused) hold(false)
    }
  }, [notice, run, reversible, activate])

  const shortcut =
    Platform.OS === 'web' && (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘Z' : 'Ctrl+Z')
  return { button, activate, shortcut }
}
