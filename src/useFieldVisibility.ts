import { useEffect } from 'react'
import { Platform } from 'react-native'

// On mobile web the keyboard can change the scrollable area after the
// browser scrolls the focused field into view. Scroll only the enclosing
// form, never the document or any content behind a dialog.
export function useFieldVisibility() {
  useEffect(() => {
    if (Platform.OS !== 'web') return
    let frame: number | undefined
    let watch: ResizeObserver | undefined
    const reveal = () => {
      frame = undefined
      const input = document.activeElement
      if (
        !(input instanceof HTMLElement) ||
        !input.matches('input:not([type=range],[type=file],[type=checkbox]),textarea')
      )
        return
      const viewport = window.visualViewport
      if (viewport && viewport.scale !== 1) return
      const top = viewport?.offsetTop ?? 0
      const bottom = top + (viewport?.height ?? window.innerHeight)
      for (let node = input.parentElement; node; node = node.parentElement) {
        if (!/^(scroll|auto)$/.test(getComputedStyle(node).overflowY)) continue
        const rect = node.getBoundingClientRect()
        const field = input.getBoundingClientRect()
        const start = Math.max(top, rect.top)
        const end = Math.min(bottom, rect.bottom)
        const pad = Math.max(0, Math.min(20, (end - start - field.height) / 2))
        if (field.bottom > end - pad) node.scrollTop += field.bottom - end + pad
        else if (field.top < start + pad) node.scrollTop -= start + pad - field.top
        break
      }
    }
    const schedule = () => {
      if (frame === undefined) frame = requestAnimationFrame(reveal)
    }
    function focus() {
      watch?.disconnect()
      const element = document.activeElement
      if (!(element instanceof HTMLElement) || !element.matches('input,textarea')) return
      if (typeof ResizeObserver !== 'undefined') {
        watch = new ResizeObserver(schedule)
        for (let node = element.parentElement; node; node = node.parentElement) {
          if (!/^(scroll|auto)$/.test(getComputedStyle(node).overflowY)) continue
          watch.observe(node)
          break
        }
      }
      schedule()
    }
    const blur = () => watch?.disconnect()
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', blur)
    window.visualViewport?.addEventListener('resize', schedule)
    return () => {
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', blur)
      window.visualViewport?.removeEventListener('resize', schedule)
      if (frame !== undefined) cancelAnimationFrame(frame)
      blur()
    }
  }, [])
}
