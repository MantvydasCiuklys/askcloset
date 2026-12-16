import React from 'react'
import { ActivityIndicator, Image, View } from 'react-native'
import type { Resume } from './useBatchCheck'
import { RefreshCw } from 'lucide-react-native'
import { Action, T, Tap, accent, center, lilac, muted, row, tile } from './ui'

type Props = {
  status: string
  preview?: string
  progress?: { current: number; total: number }
  cancel?: () => void
  resume?: Resume
}
export function PhotoProgress({ status, preview, progress, cancel, resume }: Props) {
  const steps = Math.min(20, progress?.total ?? 0)
  if (resume && progress)
    return (
      <View style={{ gap: 15 }} accessibilityLiveRegion="polite">
        <View style={[row, { gap: 13 }]}>
          {preview && (
            <Image
              source={{ uri: preview }}
              resizeMode="contain"
              style={{ width: 72, height: 90, backgroundColor: tile, borderRadius: 12 }}
            />
          )}
          <View style={{ flex: 1, gap: 6 }}>
            <T f="s" size={18}>
              {progress.total === 1
                ? 'Photo check paused'
                : `Photo ${progress.current} of ${progress.total}`}
            </T>
            <T color={muted} size={14} style={{ lineHeight: 20 }}>
              We couldn’t reach the photo service. Your selection is still here.
            </T>
          </View>
        </View>
        <Action label="Try this photo again" icon={RefreshCw} on={() => resume('retry')} />
        <Action label="Continue with manual labels" secondary on={() => resume('manual')} />
        <T size={14} color={muted} style={{ lineHeight: 20 }}>
          {progress.current > 1 ? 'Completed results are ready. ' : ''}You can name the remaining{' '}
          {progress.current === progress.total ? 'photo' : 'photos'} yourself or retry from review.
        </T>
        {cancel && (
          <Tap label="Cancel analysis" on={cancel} style={[center, { minHeight: 44 }]}>
            <T size={14} f="s" color={accent}>
              {progress.current > 1 ? 'Stop and review so far' : 'Cancel analysis'}
            </T>
          </Tap>
        )}
      </View>
    )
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
      {cancel && (
        <View style={[center, { gap: 5 }]}>
          <T size={14} color={muted} style={{ textAlign: 'center' }}>
            You'll review the results before saving.
          </T>
          <Tap label="Cancel analysis" on={cancel} style={[center, { minHeight: 44 }]}>
            <T size={14} f="s" color={accent}>
              {progress && progress.current > 1 ? 'Stop and review so far' : 'Cancel analysis'}
            </T>
          </Tap>
        </View>
      )}
    </View>
  )
}
