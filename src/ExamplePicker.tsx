import React from 'react'
import { View } from 'react-native'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { examples } from './purchase'
import type { ShoppingLayout } from './shoppingLayout'
import { Photo, Round, T, Tap, accent, center, lilac, muted, row, tile } from './ui'

type Props = {
  layout: ShoppingLayout
  index: number
  choose: (n: number) => void
}

export function ExamplePicker({ layout: { w, small, focusedExample }, index, choose }: Props) {
  return (
    <View style={[row, { gap: small ? 4 : 9 }]}>
      {(w >= 375 || focusedExample) && (
        <T f="m" color={muted} size={small ? 12 : 14} style={{ marginRight: 3 }}>
          {small ? (w >= 410 || focusedExample ? 'Examples' : 'Try') : 'Try an example'}
        </T>
      )}
      {!small && (
        <Round
          icon={ChevronLeft}
          plain
          size={28}
          glyph={16}
          label="Previous example"
          on={() => choose(index - 1)}
        />
      )}
      {examples.map((p, i) => (
        <Tap
          key={p.id}
          on={() => choose(i)}
          selected={index === i}
          label={'Check example ' + p.name}
          style={[
            center,
            {
              width: small ? (focusedExample ? 42 : w < 390 ? 29 : 35) : 46,
              height: small ? (focusedExample ? 42 : w < 365 ? 33 : 39) : 46,
              padding: 4,
              borderRadius: small ? 10 : 12,
              backgroundColor: index === i ? lilac : tile,
              borderWidth: 1.5,
              borderColor: index === i ? accent : 'transparent',
            },
          ]}
        >
          <Photo item={p} />
        </Tap>
      ))}
      {!small && (
        <Round
          icon={ChevronRight}
          plain
          size={28}
          glyph={16}
          label="Next example"
          on={() => choose(index + 1)}
        />
      )}
    </View>
  )
}
