import React from 'react'
import { ActivityIndicator, Image, View } from 'react-native'
import { T, accent, center, lilac, row, tile } from './ui'

type Props = {
  status: string
  preview?: string
  progress?: { current: number; total: number }
}
export function PhotoProgress({ status, preview, progress }: Props) {
  const steps = Math.min(20, progress?.total ?? 0)
  return (
    <View style={[center, { paddingVertical: 26, gap: 18 }]} accessibilityLiveRegion="polite">
      {preview && (
        <View
          style={[
            center,
            { width: '100%', height: 178, borderRadius: 18, backgroundColor: tile, overflow: 'hidden' },
          ]}
        >
          <Image
            source={{ uri: preview }}
            resizeMode="contain"
            style={{ width: '100%', height: '100%' }}
          />
        </View>
      )}
      <View style={[row, { gap: 9, justifyContent: 'center' }]}>
        <ActivityIndicator color={accent} />
        <T size={16} f="s" style={{ textAlign: 'center', flexShrink: 1 }}>
          {status}
        </T>
      </View>
      {progress && progress.total > 1 && (
        <View style={[row, { width: '100%', gap: 3 }]}>
          {Array.from({ length: steps }, (_, index) => {
            const step = (index * progress.total) / steps
            return (
              <View
                key={index}
                style={{
                  flex: 1,
                  borderRadius: 6,
                  height: 5,
                  backgroundColor:
                    step < progress.current - 1 ? accent : step < progress.current ? '#bd9ce9' : lilac,
                }}
              />
            )
          })}
        </View>
      )}
    </View>
  )
}
