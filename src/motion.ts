import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'

// Keep transitions optional without disabling progress indicators.
export function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      : true,
  )
  useEffect(() => {
    if (Platform.OS === 'web') {
      const media = window.matchMedia?.('(prefers-reduced-motion: reduce)')
      const update = () => setReduced(media.matches)
      media?.addEventListener?.('change', update)
      return () => media?.removeEventListener?.('change', update)
    }
    let mounted = true
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduced(enabled)
    })
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    return () => {
      mounted = false
      listener.remove()
    }
  }, [])
  return reduced
}
