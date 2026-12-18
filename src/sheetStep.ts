import { useEffect, useRef, type RefObject } from 'react'
import { Platform, type ScrollView } from 'react-native'

// The web dialog remains mounted while a step replaces the page inside it.
// Its built-in focus trap handles mount/unmount, but not these transitions.
export function useStepFocus(
  scroll: RefObject<ScrollView | null> | undefined,
  page: string,
  restore: boolean,
) {
  const openers = useRef(new Map<string, string>())
  const previous = useRef(page)
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const node: HTMLElement | undefined = scroll?.current?.getScrollableNode()
    const panel = node?.closest<HTMLElement>('[data-sheet]')
    if (!panel) return
    const label = restore && openers.current.get(page)
    function remember(e: FocusEvent) {
      if (!(e.target instanceof HTMLElement)) return
      const name = e.target.getAttribute('aria-label')
      if (name) openers.current.set(page, name)
    }
    // A sticky footer settles in a separate render. Wait for its trigger and
    // the saved scroll offset before focusing, without moving the list again.
    const frame =
      previous.current === page
        ? undefined
        : requestAnimationFrame(() => {
            if (!panel.closest('[role="dialog"]')) return
            const buttons = Array.from(panel.querySelectorAll<HTMLElement>('[role="button"],button'))
            const opener = label && buttons.find((b) => b.getAttribute('aria-label') === label)
            const target = opener || buttons[0]
            target?.focus({ preventScroll: true })
          })
    previous.current = page
    if (restore) panel.addEventListener('focusin', remember)
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      panel.removeEventListener('focusin', remember)
    }
  }, [page, restore, scroll])
}
