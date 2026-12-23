import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Check } from 'lucide-react-native'
import { basicColors } from './basicColors'
import { Tap, accent, center, paper, row } from './ui'

const palette = Object.keys(basicColors)

// Two rows of common colors. A rarer one in use takes the last place.
export function shownColors(active?: string, all = false) {
  if (all) return palette
  const colors = palette.slice(0, 16)
  if (active && palette.includes(active) && !colors.includes(active)) colors[colors.length - 1] = active
  return colors
}

type Props = { colors: string[]; active?: string; on: (color: string) => void }

export function ColorSwatches({ colors, active, on }: Props) {
  const { width } = useWindowDimensions()
  const size = width < 375 ? 24 : 28
  return (
    <View style={[row, { flexWrap: 'wrap', marginHorizontal: -3 }]}>
      {colors.map((shade) => (
        <Tap
          key={shade}
          label={'Color: ' + shade}
          selected={shade === active}
          on={() => on(shade)}
          style={[center, { width: '12.5%', minHeight: 42 }]}
        >
          <View
            style={[
              center,
              {
                padding: 2,
                borderWidth: 2,
                borderRadius: 24,
                borderColor: shade === active ? accent : 'transparent',
              },
            ]}
          >
            <View
              style={{
                width: size,
                height: size,
                borderRadius: 16,
                backgroundColor: basicColors[shade],
                borderWidth: 1,
                borderColor: '#281f3122',
              }}
            />
            {shade === active && (
              <View
                style={[
                  center,
                  {
                    position: 'absolute',
                    right: -3,
                    top: -3,
                    width: 15,
                    height: 15,
                    backgroundColor: accent,
                    borderRadius: 10,
                  },
                ]}
              >
                <Check size={11} color={paper} strokeWidth={3} />
              </View>
            )}
          </View>
        </Tap>
      ))}
    </View>
  )
}
