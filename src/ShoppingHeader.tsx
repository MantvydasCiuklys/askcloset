import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Columns2, Trash2 } from 'lucide-react-native'
import { checkLimit, checkId, type Check } from './checks'
import { Photo, T, Tap, Round, accent, muted, tile, lilac, row, spread, center } from './ui'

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
  const scale = tiny ? Math.min(37, Math.max(29, (w - 169) / 4)) : small ? 42 : 49
  const mixed = checks.some((c) => !!c.check.piece.template)
  const comparing = checks.length > 1
  const next = checks.length === checkLimit ? checks.find((shot) => checkId(shot) !== active) : undefined
  return (
    <View style={{ marginTop: active ? 16 : 0, marginBottom: active ? (small ? 13 : 19) : 0, gap: 7 }}>
      {small && (
        <T f="s" size={14}>
          Recent checks
        </T>
      )}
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
                <Photo thumbnail item={item} />
              </Tap>
            )
          })}
        </View>
        <View style={[row, { gap: small ? 3 : 12 }]}>
          {comparing && (
            <Tap
              label={mixed ? 'Compare items' : 'Compare photos'}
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
                {small ? 'Compare' : mixed ? 'Compare items' : 'Compare photos'}
              </T>
            </Tap>
          )}
          <Round
            label={mixed ? 'Clear recent checks' : 'Clear recent photos'}
            size={tiny ? 30 : 36}
            glyph={16}
            icon={Trash2}
            plain
            on={clear}
          />
        </View>
      </View>
      {next && (
        <T size={small ? 12 : 13} color={muted}>
          The next check replaces {next.check.piece.name.toLowerCase()} in this row.
        </T>
      )}
    </View>
  )
}
