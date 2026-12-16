import React from 'react'
import { View } from 'react-native'
import { ArrowLeft, ArrowRight } from 'lucide-react-native'
import { T, accent, font, lilac, muted, row, spread, tile } from './ui'

// A camera circling toward +X sees a point on the garment's front (+Z)
// project to the left. Use the same screen direction for a rotating hanger.
export function TurnDirection({
  reverse,
  change,
  disabled,
}: {
  disabled?: boolean
  reverse: boolean
  change: (value: boolean) => void
}) {
  return (
    <View style={[spread, { gap: 8 }]}>
      <T f="m" size={14} style={{ flexShrink: 1 }}>
        Front moved
      </T>
      <View style={[row, { gap: 3, backgroundColor: tile, padding: 3, borderRadius: 14 }]}>
        {[false, true].map((right) => {
          const name = right ? 'Right' : 'Left'
          const selected = right === reverse
          const color = selected ? accent : muted
          return (
            <button
              type="button"
              disabled={disabled}
              key={name}
              aria-label={'Front first turned ' + name.toLowerCase() + ' in the video'}
              aria-pressed={selected}
              onClick={() => change(right)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: disabled ? 'default' : 'pointer',
                minWidth: 68,
                minHeight: 40,
                padding: 4,
                gap: 4,
                color,
                fontSize: 14,
                fontFamily: selected ? font.s : font.m,
                borderRadius: 11,
                border: '1px solid ' + (selected ? accent : 'transparent'),
                backgroundColor: selected ? lilac : tile,
              }}
            >
              {!right && <ArrowLeft color={color} size={15} />}
              {name}
              {right && <ArrowRight color={color} size={15} />}
            </button>
          )
        })}
      </View>
    </View>
  )
}
