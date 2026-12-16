import React from 'react'
import { View } from 'react-native'
import { T, muted } from './ui'

export type GarmentViewerProps = {
  bytes: Uint8Array
  label: string
  compare?: { bytes: Uint8Array; label: string }
  reference?: { first: boolean; label: string; source: string; image: React.ReactNode }
  fallback: React.ReactNode
  compact?: boolean
  captures?: { uri: string; angle: number }[]
}

export function GarmentViewer({ fallback, compare }: GarmentViewerProps) {
  return (
    <View style={{ gap: 12 }}>
      {fallback}
      <T size={14} color={muted} style={{ textAlign: 'center', lineHeight: 20 }}>
        {compare
          ? 'Open AskCloset in a browser to compare these garments in 3D.'
          : 'Open AskCloset in a browser to rotate this garment in 3D.'}
      </T>
    </View>
  )
}
