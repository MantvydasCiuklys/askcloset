import { useLayoutEffect, useRef, useState } from 'react'
import { Platform, type View } from 'react-native'

const canObserve = Platform.OS === 'web' && typeof IntersectionObserver !== 'undefined'
const callbacks = new WeakMap<Element, (visible: boolean) => void>()
let observer: IntersectionObserver | undefined

// Keep a few rows ready in either direction. scrollMargin includes nested
// scroll views (the wardrobe tab and sheets) in browsers that support it.
const margins = { rootMargin: '240px', scrollMargin: '240px' }

export function usePhotoVisibility() {
  const ref = useRef<View>(null)
  const [visible, setVisible] = useState(!canObserve)
  useLayoutEffect(() => {
    if (!canObserve || !ref.current) return
    const element = ref.current as unknown as Element
    // Start the first visible rows before the first observer notification.
    // Cached photos can paint immediately, ahead of the surrounding rows.
    const box = element.getBoundingClientRect()
    if (box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth)
      setVisible(true)
    observer ??= new IntersectionObserver((entries) => {
      for (const entry of entries) callbacks.get(entry.target)?.(entry.isIntersecting)
    }, margins)
    callbacks.set(element, setVisible)
    observer.observe(element)
    return () => {
      observer?.unobserve(element)
      callbacks.delete(element)
    }
  }, [])
  return { ref, visible }
}
