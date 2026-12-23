import { useEffect, useRef, type RefObject } from 'react'
import { Platform, type ScrollView } from 'react-native'

// “Work, change occasion for Friday” starts with a value that the step may have changed.
const action = (label: string) => label.slice(label.indexOf(', ') + 1)

// The web dialog remains mounted while a step replaces the page inside it.
// Its built-in focus trap handles mount/unmount, but not these transitions.
export function useStepFocus(
  scroll: { ref: RefObject<ScrollView | null>; y: number } | null,
  page: string,
  restore: boolean,
) {
  const openers = useRef(new Map<string, string>())
  const previous = useRef(page)
  useEffect(() => {
    if (Platform.OS !== 'web' || !scroll) return
    const node: HTMLElement | undefined = scroll.ref.current?.getScrollableNode()
    const panel = node?.closest<HTMLElement>('[data-sheet]')
    if (!node || !panel) return
    const label = restore && openers.current.get(page)
    const remember = (e: Event) => {
      if (!(e.target instanceof Element)) return
      const name = e.target.closest('[role="button"],button')?.getAttribute('aria-label')
      if (!name) return
      openers.current.set(page, name)
      // Focusing a button can scroll it into view and activate it before
      // the throttled ScrollView event. Capture the offset before the swap.
      scroll.y = node.scrollTop
    }
    // A sticky footer settles in a separate render. Wait for its trigger and
    // the saved scroll offset before focusing.
    const frame =
      previous.current === page
        ? undefined
        : requestAnimationFrame(() => {
            if (!panel.closest('[role="dialog"]')) return
            const buttons = Array.from(panel.querySelectorAll<HTMLElement>('[role="button"],button'))
            const named = (test: (name: string) => boolean) =>
              buttons.find((b) => test(b.getAttribute('aria-label') ?? ''))
            const opener =
              label &&
              (named((name) => name === label) ?? named((name) => action(name) === action(label)))
            // If the grid reflowed during a phone rotation, the previous
            // offset can hide the opener. Move only the sheet's scroller.
            if (opener && node.contains(opener)) {
              const view = node.getBoundingClientRect()
              const box = opener.getBoundingClientRect()
              const middle = box.top + box.height / 2
              if (middle < view.top || middle > view.bottom)
                node.scrollTop += middle - (view.top + view.height / 2)
            }
            const target = opener || buttons[0]
            target?.focus({ preventScroll: true })
          })
    previous.current = page
    if (restore) {
      panel.addEventListener('focusin', remember)
      panel.addEventListener('click', remember, true)
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      panel.removeEventListener('focusin', remember)
      panel.removeEventListener('click', remember, true)
    }
  }, [page, restore, scroll])
}
