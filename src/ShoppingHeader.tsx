import React, { useId, type ReactNode } from 'react'
import { Platform, View, Text, useWindowDimensions, StyleSheet } from 'react-native'
import { Defs, LinearGradient, Path, Rect, Stop, Svg } from 'react-native-svg'
import { Columns2, ClipboardPaste, Trash2 } from 'lucide-react-native'
import { checkLimit, checkId, type Check } from './checks'
import {
  Photo,
  T,
  Tap,
  Round,
  accent,
  ink,
  muted,
  tile,
  lilac,
  row,
  spread,
  center,
  font,
  Stars,
} from './ui'

export function CheckPrompt({ actions }: { actions: ReactNode }) {
  const { width: w } = useWindowDimensions()
  const stack = w < 920,
    small = w < 640
  const size = small ? (w < 375 ? 25 : 28) : 35
  const grad = 'paper' + useId().replace(/[^a-z0-9]/gi, '')
  return (
    <View
      style={[
        stack ? {} : spread,
        {
          gap: small ? 13 : 19,
          backgroundColor: '#f6f1fc',
          borderRadius: small ? 19 : 23,
          overflow: 'hidden',
          paddingHorizontal: small ? 14 : 28,
          paddingVertical: small ? 15 : 24,
        },
      ]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={grad} x1="0%" y1="0%" x2="95%" y2="65%">
              <Stop offset="0%" stopColor="#f8f2f0" />
              <Stop offset="60%" stopColor="#f4effc" />
              <Stop offset="100%" stopColor="#eee8fb" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={'url(#' + grad + ')'} />
        </Svg>
        {w > 1110 && (
          <View
            style={{ position: 'absolute', right: 418, top: 0, bottom: 0, width: w >= 1320 ? 223 : 137 }}
          >
            <Svg width="100%" height="100%" viewBox="0 0 237 112" preserveAspectRatio="xMidYMid meet">
              <Path
                d="M1 92 Q44 75 84 87 C160 104 167 15 126 36 C93 53 130 102 224 54"
                stroke="#996bc3"
                opacity={0.57}
                strokeWidth={1.6}
                strokeDasharray="4.3 6"
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M206 52L226 53L216 70"
                fill="none"
                stroke="#996bc3"
                opacity={0.65}
                strokeWidth={1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        )}
      </View>
      <View style={{ gap: small ? 5 : 7, flexShrink: 1 }}>
        <View style={[row, { gap: 9 }]}>
          <Text
            accessibilityRole="header"
            style={{ fontFamily: font.h, fontSize: size, letterSpacing: -size * 0.046, color: ink }}
          >
            Will I <Text style={{ fontFamily: font.i, color: accent }}>wear it?</Text>
          </Text>
          <Stars size={small ? 22 : 27} />
        </View>
        <T
          size={small ? 14 : 15}
          color="#595360"
          style={{ lineHeight: small ? 19 : 22, maxWidth: w >= 1110 ? 440 : undefined }}
        >
          {small
            ? 'Snap an item or a whole outfit. Find similar pieces and see what goes with it.'
            : 'Spot similar pieces and see outfits with clothes you own.'}
        </T>
      </View>
      <View style={{ gap: 8, alignSelf: stack ? 'stretch' : 'flex-end' }}>
        {actions}
        {!stack && Platform.OS === 'web' && (
          <View style={[row, center, { gap: 7 }]}>
            <ClipboardPaste size={14} color={muted} />
            <T size={13} color={muted}>
              Drop a photo or paste a screenshot
            </T>
          </View>
        )}
      </View>
    </View>
  )
}

type RecentProps = {
  checks: Check[]
  active: string
  select: (id: string) => void
  compare: () => void
  clear: () => void
}
export function RecentChecks({ checks, active, select, compare, clear }: RecentProps) {
  const { width: w } = useWindowDimensions()
  const tiny = w < 380,
    small = w < 640
  const scale = tiny ? 37 : small ? 42 : 49
  const comparing = checks.some((c) => checkId(c) === active)
  return (
    <View style={{ marginBottom: small ? 13 : 19, gap: 7 }}>
      <View
        style={[
          spread,
          {
            paddingVertical: small ? 8 : 11,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: '#efedf1',
            gap: 6,
          },
        ]}
      >
        <View style={[row, { gap: small ? 5 : 10, flexShrink: 1 }]}>
          {!small && (
            <View style={{ gap: 3, marginRight: 8 }}>
              <T f="s" size={15}>
                Recent checks
              </T>
              <T size={13} color={muted}>
                Up to {checkLimit} per session
              </T>
            </View>
          )}
          {checks.map((shot, n) => {
            const id = checkId(shot),
              selected = active === id
            const item = shot.check.piece
            return (
              <Tap
                key={id}
                on={() => select(id)}
                label={'View check ' + (n + 1) + ', ' + item.name}
                selected={selected}
                style={[
                  center,
                  {
                    width: scale,
                    height: scale,
                    borderRadius: 12,
                    padding: 4,
                    borderColor: selected ? accent : 'transparent',
                    borderWidth: 1.5,
                    backgroundColor: selected ? lilac : tile,
                  },
                ]}
              >
                <Photo item={item} />
              </Tap>
            )
          })}
        </View>
        <View style={[row, { gap: small ? 3 : 12 }]}>
          {comparing && (
            <Tap
              label="Compare photos"
              on={compare}
              style={[
                row,
                center,
                {
                  gap: 6,
                  borderRadius: 20,
                  backgroundColor: lilac,
                  paddingHorizontal: tiny ? 9 : 13,
                  minHeight: 38,
                },
              ]}
            >
              {!tiny && <Columns2 size={16} color={accent} />}
              <T color={accent} f="s" size={small ? 13 : 14}>
                {small ? 'Compare' : 'Compare photos'}
              </T>
            </Tap>
          )}
          <Round
            label="Clear recent photos"
            size={tiny ? 30 : 36}
            glyph={16}
            icon={Trash2}
            plain
            on={clear}
          />
        </View>
      </View>
      {checks.length === checkLimit && (
        <T size={small ? 12 : 13} color={muted}>
          The next photo replaces check {checks.findIndex((shot) => checkId(shot) !== active) + 1}. Save
          it first to keep it.
        </T>
      )}
    </View>
  )
}
