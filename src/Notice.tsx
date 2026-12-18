import React, { useEffect, useRef, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Undo2 } from 'lucide-react-native'
import { tabLayout } from './navigationLayout'
import { T, Tap, center, ink, row } from './ui'

type Notice = {
  text: string
  scope: string
  undo?: () => void
}

export function useNotice(scope: string) {
  const [notice, show] = useState<Notice>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  function notify(text: string, undo?: () => void) {
    clearTimeout(timer.current)
    show({ text, undo, scope })
    timer.current = setTimeout(() => show(undefined), undo ? 5800 : 2700)
  }
  // Don’t carry a confirmation for the previous find over to a new one.
  // Keep reversible changes accessible while the owner navigates.
  useEffect(() => {
    show((current) => (current && !current.undo && current.scope !== scope ? undefined : current))
  }, [scope])
  return { notice, notify, clearNotice: () => show(undefined) }
}

export function NoticeBar({ notice, mobile }: { notice: Notice; mobile: boolean }) {
  const { text, undo } = notice
  const { left, right, bottom } = useSafeAreaInsets()
  const { width, height, fontScale } = useWindowDimensions()
  const room = width - left - right
  const nav = mobile ? tabLayout(room, height, fontScale).height : 0
  const stacked = !!undo && room < 100 + 115 * fontScale
  const compact = room / fontScale < 180
  return (
    <View
      pointerEvents="box-none"
      style={[
        center,
        {
          position: 'absolute',
          bottom: bottom + nav + (mobile ? 10 : 24),
          left: left + 12,
          right: right + 12,
        },
      ]}
    >
      <View
        accessibilityLiveRegion="polite"
        pointerEvents={undo ? 'box-none' : 'none'}
        style={[
          stacked ? center : row,
          {
            backgroundColor: ink,
            paddingHorizontal: compact ? 12 : 19,
            paddingBottom: stacked ? 4 : 0,
            minHeight: 46,
            borderRadius: 22,
            gap: stacked ? 0 : compact ? 10 : 14,
            maxWidth: '100%',
          },
        ]}
      >
        <T
          f="m"
          size={14}
          color="white"
          style={{
            flexShrink: 1,
            paddingTop: 11,
            paddingBottom: stacked ? 0 : 11,
            textAlign: stacked ? 'center' : 'auto',
          }}
        >
          {text}
        </T>
        {undo && (
          <Tap label="Undo" on={undo} style={[row, { minHeight: 44, padding: 2, gap: 5 }]}>
            {(stacked || !compact) && <Undo2 size={16} color="#dec8ff" />}
            <T size={14} f="s" color="#e5d6ff">
              Undo
            </T>
          </Tap>
        )}
      </View>
    </View>
  )
}
