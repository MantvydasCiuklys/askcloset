import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useSheetWidth } from './ui'

// Give the photo its own column in landscape. A brush canvas consumes drag
// gestures, so reaching a brush or undo control must not require scrolling it.
export function usePhotoLayout(edit: 'crop' | 'retouch') {
  const { width, height } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const space = width - safe.left - safe.right
  const side = (space >= 540 && height < 590) || (space >= 820 && height < 735)
  const compact = height < 680
  const short = height < 510
  const tools = space < 700 ? 255 : 310
  const inset = (width < 600 ? safe.bottom : 0) + Math.max(0, safe.top - (short ? 8 : 24))
  const max = height - inset
  const retouch = edit === 'retouch'
  useSheetWidth(side ? 860 : undefined)
  const stage = side
    ? Math.max(135, Math.min(442, max - (short ? 163 : 238) - (retouch ? 27 : 0)))
    : retouch
      ? Math.max(140, Math.min(435, max - (compact ? 407 : 452)))
      : Math.max(151, Math.min(397, max - (compact ? 367 : 438)))
  return { side, stage, tools, compact, short, screenWidth: width }
}
