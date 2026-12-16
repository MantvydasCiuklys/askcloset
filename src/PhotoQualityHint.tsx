import React, { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Focus, Sun } from 'lucide-react-native'
import type { Capture } from './capture'
import { photoQuality, type PhotoQuality } from './photoQuality'
import { T, muted, row } from './ui'

// Decoding every full-size source in a camera roll at once is expensive on
// phones. Sample one at a time and skip views dismissed while waiting.
let pending = Promise.resolve()

export function PhotoQualityHint({ shot, compact }: { shot?: Capture; compact?: boolean }) {
  const photo = shot?.size && (shot.cutoutOnly ? shot.original : (shot.crop?.image ?? shot.original))
  const [hint, setHint] = useState<PhotoQuality>()
  useEffect(() => {
    let active = true
    setHint(undefined)
    if (photo) {
      pending = pending.then(async () => {
        if (!active) return
        const quality = await photoQuality(photo)
        if (active) setHint(quality)
      })
    }
    return () => {
      active = false
    }
  }, [photo])
  if (!hint) return null
  const dark = hint === 'dark'
  const Icon = dark ? Sun : Focus
  return (
    <View style={[row, { gap: 5 }]} accessibilityLiveRegion="polite">
      <Icon size={14} color={muted} />
      <T color={muted} size={compact ? 12 : 14} style={{ flexShrink: 1, lineHeight: compact ? 16 : 19 }}>
        {dark ? 'Looks dark' : 'Looks blurry'}
        {!compact &&
          (dark ? '. More light can help with colors.' : '. Try a steadier shot for clearer edges.')}
      </T>
    </View>
  )
}
