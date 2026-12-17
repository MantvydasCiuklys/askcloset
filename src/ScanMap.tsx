import React, { useState } from 'react'
import { Image, View, useWindowDimensions } from 'react-native'
import type { BatchPhoto, Capture } from './capture'
import { markerSize, scanMarkers } from './scanMarkers'
import { Tap, T, accent, center, ink, tile } from './ui'

type Props = {
  source: Capture
  photos: BatchPhoto[]
  large?: boolean
  markerLabel?: string
  markerNumbers?: number[]
  select: (index: number) => void
}

export function ScanMap({
  source,
  photos,
  select,
  markerLabel = 'Toggle scan piece',
  markerNumbers,
  large,
}: Props) {
  const { height } = useWindowDimensions()
  const [width, setWidth] = useState(0)
  if (!source.size) return null
  const area = {
    width,
    height: Math.max(
      142,
      Math.min(
        large ? 440 : 256,
        height * (large ? 0.51 : 0.27),
        (width * source.size.height) / source.size.width,
      ),
    ),
  }
  const points = width
    ? scanMarkers(
        source.size,
        area,
        photos.map((p) => p.capture?.crop?.bounds),
      )
    : []
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ height: area.height, borderRadius: 16, overflow: 'hidden', backgroundColor: tile }}
    >
      <Image
        source={{ uri: source.original }}
        accessibilityLabel="Original scan photo"
        resizeMode="contain"
        style={{ width: '100%', height: '100%' }}
      />
      {points.map(({ x, y }, index) => {
        const { capture, included } = photos[index]
        const number = markerNumbers?.[index] ?? index + 1
        if (!capture) return null
        return (
          <Tap
            key={capture.piece.id}
            label={`${markerLabel} ${number}, ${capture.piece.name || 'needs details'}`}
            selected={included}
            on={() => select(index)}
            style={[
              center,
              {
                position: 'absolute',
                left: x - markerSize / 2,
                top: y - markerSize / 2,
                width: markerSize,
                height: markerSize,
              },
            ]}
          >
            <View
              style={[
                center,
                {
                  height: 28,
                  width: 28,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderColor: included ? 'white' : ink,
                  backgroundColor: included ? accent : 'white',
                },
              ]}
            >
              <T f="b" size={14} color={included ? 'white' : ink}>
                {number}
              </T>
            </View>
          </Tap>
        )
      })}
    </View>
  )
}
