import React, { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Undo2 } from 'lucide-react-native'
import { tabLayout } from './navigationLayout'
import { useUndoShortcut } from './useUndoShortcut'
import { T, Tap, center, ink, row } from './ui'

// Where to go after a change, such as the outfits that new clothes make.
export type Next = { label: string; on: () => void }
type Notice = {
  text: string
  scope: string
  undo?: () => void
  next?: Next
  hold: (paused: boolean, delay?: number) => void
}

const timeout = (actionable: boolean) => (actionable ? 9000 : 2700)

const action = (notice?: Notice) => notice?.undo ?? notice?.next?.on

async function accessibleDelay(delay: number, actionable: boolean) {
  const reader = await AccessibilityInfo.isScreenReaderEnabled()
  const duration = reader ? Math.max(delay, actionable ? 30000 : 6000) : delay
  return Platform.OS === 'android'
    ? Math.max(duration, await AccessibilityInfo.getRecommendedTimeoutMillis(duration))
    : duration
}

export function useNotice(scope: string) {
  const [notice, show] = useState<Notice>()
  function notify(text: string, undo?: () => void, next?: Next) {
    // Each confirmation owns its clock. A late timeout or accessibility
    // preference from an earlier action must never expire its replacement.
    let timer: ReturnType<typeof setTimeout>
    const shown: Notice = {
      text,
      undo,
      next,
      scope,
      hold(paused, delay = timeout(!!(undo ?? next))) {
        clearTimeout(timer)
        if (!paused) timer = setTimeout(() => show((n) => (n === shown ? undefined : n)), delay)
      },
    }
    show(shown)
  }
  useEffect(() => {
    if (!notice) return
    let current = true
    notice.hold(false)
    if (Platform.OS !== 'web') {
      const delay = timeout(!!action(notice))
      accessibleDelay(delay, !!action(notice))
        .then((duration) => {
          if (current && duration > delay) notice.hold(false, duration)
        })
        .catch(() => {}) // Keep the default timer if the platform can't report a preference.
    }
    return () => {
      current = false
      notice.hold(true)
    }
  }, [notice])
  // Don’t carry a confirmation for the previous find over to a new one.
  // Keep reversible changes accessible while the owner navigates.
  useEffect(() => {
    show((current) => (current && !current.undo && current.scope !== scope ? undefined : current))
  }, [scope])
  return { notice, notify, clearNotice: () => show(undefined) }
}

export function NoticeBar({ notice, mobile }: { notice?: Notice; mobile: boolean }) {
  const { left, right, bottom } = useSafeAreaInsets()
  const { width, height, fontScale } = useWindowDimensions()
  const { button, shortcut, activate } = useUndoShortcut(notice, action(notice))
  const label = notice?.undo ? 'Undo' : notice?.next?.label
  useEffect(() => {
    if (Platform.OS === 'ios' && notice)
      AccessibilityInfo.announceForAccessibilityWithOptions(
        notice.text + (label ? `. ${label} available.` : ''),
        { queue: true },
      )
  }, [notice, label])
  const room = width - left - right
  const nav = mobile ? tabLayout(room, height, fontScale).height : 0
  const stacked = !!label && room < (notice?.undo ? 100 + 115 * fontScale : 325 * fontScale)
  const compact = room / fontScale < 180
  return (
    <View
      pointerEvents="box-none"
      role={Platform.OS === 'web' ? 'status' : undefined}
      accessibilityLiveRegion="polite"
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
      {notice && (
        <View
          pointerEvents={label ? 'box-none' : 'none'}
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
              pointerEvents: 'none',
              flexShrink: 1,
              paddingTop: 11,
              paddingBottom: stacked ? 0 : 11,
              textAlign: stacked ? 'center' : 'auto',
            }}
          >
            {notice.text}
          </T>
          {label && (
            <Tap
              ref={button}
              label={label}
              on={activate}
              style={[row, { minHeight: 44, padding: 2, gap: 5, borderRadius: 8 }]}
              hover={{ backgroundColor: '#49395e' }}
            >
              {notice.undo && (stacked || !compact) && <Undo2 size={16} color="#dec8ff" />}
              <T size={14} f="s" color="#e5d6ff">
                {label}
              </T>
              {!mobile && notice.undo && shortcut && (
                <T size={13} color="#e5d6ff">
                  {shortcut}
                </T>
              )}
            </Tap>
          )}
        </View>
      )}
    </View>
  )
}
