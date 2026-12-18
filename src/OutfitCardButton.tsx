import React, { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Platform, View, useWindowDimensions } from 'react-native'
import { Check, Download, RefreshCw, Share2 } from 'lucide-react-native'
import { CardSurface } from './CardSurface'
import type { CardActions } from './cardScene'
import {
  canCompareCard,
  cardColors,
  outfitCard,
  type CardColor,
  type OutfitCardSource,
} from './outfitCard'
import {
  Action,
  Round,
  Sheet,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  ink,
  line,
  muted,
  paper,
  row,
  tile,
} from './ui'

export function OutfitCardButton({ source, inset = 10 }: { source: OutfitCardSource; inset?: number }) {
  const [draft, open] = useState<OutfitCardSource>()
  if (!source.items.length) return null
  return (
    <>
      <Round
        label="Share outfit image"
        icon={Share2}
        size={42}
        glyph={18}
        plain
        style={{ position: 'absolute', right: inset, top: inset, backgroundColor: '#fffffff2' }}
        on={() => open(source)}
      />
      {!!draft && <CardEditor source={draft} close={() => open(undefined)} />}
    </>
  )
}

function CardEditor({ source, close }: { source: OutfitCardSource; close: () => void }) {
  const { width: w, height: h } = useWindowDimensions()
  const split = w >= 800 || (w >= 520 && h < 545)
  const short = h < 745
  const alternative = canCompareCard(source)
  const inline = !split && short && alternative
  const [color, choose] = useState<CardColor>('Lilac')
  const [compare, showBoth] = useState(alternative)
  const [attempt, retry] = useState(0)
  const [busy, working] = useState(false)
  const [warning, warn] = useState('')
  const [available, measure] = useState(0)
  const space = split
    ? Math.min(w * 0.395, Math.max(144, (h - 100) * 0.8))
    : Math.max(170, (h - (short ? 284 : alternative ? 380 : 315)) * 0.8)
  const width = Math.floor(Math.min(space, available - 2, 318))
  const scene = useMemo(() => outfitCard(source, color, compare), [source, color, compare])
  const key = [attempt, color, compare, width].join(':')
  const [result, setResult] = useState<{ key: string; actions?: CardActions }>()
  const ready = useCallback((actions: CardActions) => setResult({ key, actions }), [key])
  const fail = useCallback(() => setResult({ key }), [key])
  const current = result?.key === key ? result : undefined
  const actions = current?.actions
  const failed = !!current && !actions
  const save = async (type: 'share' | 'download') => {
    const action = actions?.[type]
    if (busy || !action) return
    warn('')
    working(true)
    try {
      await action()
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError')
        warn(
          type === 'share'
            ? 'Couldn’t open sharing. Please try again.'
            : 'Couldn’t save the image. Please try again.',
        )
    } finally {
      working(false)
    }
  }
  const tools = (
    <View style={{ gap: 9 }}>
      {!!warning && (
        <View accessibilityLiveRegion="polite">
          <T color="#923050" size={14}>
            {warning}
          </T>
        </View>
      )}
      {failed ? (
        <Action label="Try again" icon={RefreshCw} on={() => retry((n) => n + 1)} />
      ) : (
        <View style={[row, { gap: 8 }]}>
          {!!actions?.share && (
            <Action
              label="Share"
              icon={Share2}
              disabled={busy}
              on={() => void save('share')}
              style={{ flex: 1, height: 48, paddingHorizontal: 7 }}
            />
          )}
          {(!actions || !!actions.download) && (
            <Action
              label={
                !actions ? 'Preparing image…' : Platform.OS === 'web' ? 'Download PNG' : 'Save to Files'
              }
              icon={actions ? Download : undefined}
              secondary={!!actions?.share}
              disabled={busy || !actions}
              on={() => void save('download')}
              style={{ flex: 1.4, height: 48, paddingHorizontal: 7 }}
            />
          )}
        </View>
      )}
    </View>
  )
  return (
    <Sheet
      title="Share outfit image"
      width={split ? 740 : 426}
      close={() => {
        if (!busy) close()
      }}
    >
      <View
        style={{
          flexDirection: split ? 'row' : 'column',
          gap: split ? 20 : short ? 8 : 14,
          alignItems: 'center',
        }}
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
      >
        <View
          style={[
            center,
            {
              width: width > 0 ? width + 2 : '100%',
              height: width > 0 ? width * 1.25 + 2 : 175,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: line,
              backgroundColor: paper,
              overflow: 'hidden',
            },
          ]}
        >
          {width > 0 && !failed && (
            <CardSurface key={key} scene={scene} width={width} ready={ready} fail={fail} />
          )}
          {!current && (
            <View style={{ position: 'absolute' }}>
              <ActivityIndicator color={accent} />
            </View>
          )}
          {failed && (
            <View accessibilityLiveRegion="polite" style={{ padding: 12 }}>
              <T f="m" size={14} color={muted} style={{ textAlign: 'center', lineHeight: 21 }}>
                Couldn’t prepare all the pieces. Check your connection and try again.
              </T>
            </View>
          )}
        </View>
        <View style={{ gap: short ? 7 : 14, ...(split ? { flex: 1 } : { width: '100%' as const }) }}>
          <View
            style={{
              flexDirection: inline ? 'row' : 'column',
              gap: short ? 6 : 14,
              alignItems: inline ? 'center' : 'stretch',
            }}
          >
            {alternative && (
              <View
                style={[
                  row,
                  {
                    padding: 4,
                    gap: 4,
                    borderRadius: 14,
                    backgroundColor: tile,
                    ...(inline ? { flex: 1 } : {}),
                  },
                ]}
              >
                {[false, true].map((pair) => (
                  <Tap
                    key={String(pair)}
                    label={pair ? 'Both looks' : 'This look'}
                    selected={pair === compare}
                    disabled={busy}
                    on={() => {
                      warn('')
                      showBoth(pair)
                    }}
                    style={[
                      center,
                      {
                        flex: 1,
                        borderRadius: 11,
                        backgroundColor: pair === compare ? paper : tile,
                        minHeight: 42,
                      },
                    ]}
                  >
                    <T f="s" size={inline ? 12 : 14} color={pair === compare ? accent : muted}>
                      {pair ? 'Both looks' : 'This look'}
                    </T>
                  </Tap>
                ))}
              </View>
            )}
            <View style={[row, { gap: inline ? 0 : 5 }]}>
              {!inline && (
                <T size={14} f="s" style={{ flex: 1 }}>
                  Background
                </T>
              )}
              {(Object.keys(cardColors) as CardColor[]).map((tone) => (
                <Tap
                  key={tone}
                  label={tone + ' background'}
                  disabled={busy}
                  selected={color === tone}
                  on={() => {
                    warn('')
                    choose(tone)
                  }}
                  style={[
                    center,
                    {
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      borderWidth: 2,
                      borderColor: color === tone ? accent : 'transparent',
                    },
                  ]}
                >
                  <View
                    style={[
                      center,
                      { width: 34, height: 34, borderRadius: 17, backgroundColor: cardColors[tone][0] },
                    ]}
                  >
                    {color === tone && <Check size={17} color={ink} />}
                  </View>
                </Tap>
              ))}
            </View>
          </View>
          <T color={muted} size={13} style={{ lineHeight: 19 }}>
            {short
              ? 'Only the image is included.'
              : 'Only the image is included. Your profile, prices and store links stay private.'}
          </T>
          {split && tools}
        </View>
      </View>
      {!split && <SheetFooter>{tools}</SheetFooter>}
    </Sheet>
  )
}
