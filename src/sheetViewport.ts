import { useLayoutEffect, useState } from 'react'
import { Platform } from 'react-native'

// Phone browsers often resize just the visual viewport for the keyboard.
// Keep actions above it and let the form scroll independently. Pinch zoom
// must still work without moving the sheet under the user's fingers.
export function useSheetViewport(height: number) {
  const [insets, update] = useState({ top: 0, bottom: 0 })
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !window.visualViewport) return
    const viewport = window.visualViewport
    let frame: number | undefined
    const measure = () => {
      frame = undefined
      if (viewport.scale !== 1) return
      const top = Math.max(0, Math.round(viewport.offsetTop))
      const bottom = Math.max(0, Math.round(height - viewport.height - top))
      update((previous) =>
        previous.top === top && previous.bottom === bottom ? previous : { top, bottom },
      )
    }
    const schedule = () => {
      if (frame === undefined) frame = requestAnimationFrame(measure)
    }
    measure()
    viewport.addEventListener('resize', schedule)
    viewport.addEventListener('scroll', schedule)
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', schedule)
      viewport.removeEventListener('scroll', schedule)
    }
  }, [height])
  return insets
}
