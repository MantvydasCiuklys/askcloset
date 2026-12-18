import React from 'react'
import { Image } from 'expo-image'
import type { ImageStyle, StyleProp } from 'react-native'

type Props = {
  source: number | { uri: string }
  accessibilityLabel?: string
  style?: StyleProp<ImageStyle>
  resizeMode?: 'contain'
  onError?: () => void
}

// Retain transparency on Android as well as iOS. Never add a second, persistent
// copy of a shopper’s private photo to the native image loader's disk cache.
export function ProductImage({ source, accessibilityLabel, style, onError }: Props) {
  return (
    <Image
      source={source}
      accessibilityLabel={accessibilityLabel}
      style={style}
      contentFit="contain"
      cachePolicy={typeof source === 'number' ? 'memory-disk' : 'memory'}
      onError={onError}
    />
  )
}
