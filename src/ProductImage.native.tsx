import React from 'react'
import { Image } from 'expo-image'
import type { ImageProps } from 'react-native'

// Expo Image decodes the product images with their alpha channels on both platforms.
export function ProductImage({ source, accessibilityLabel, style }: ImageProps) {
  return (
    <Image
      source={source as any}
      accessibilityLabel={accessibilityLabel}
      style={style as any}
      contentFit="contain"
    />
  )
}
