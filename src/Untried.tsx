import React from 'react'
import { View } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import type { Piece } from './stylist'
import { Photo, T, Tap, accent, muted, row, tile } from './ui'

// The best time to find out that a purchase isn't right is while it can go back.
export function Untried({ piece, days, on }: { piece: Piece; days: number; on: () => void }) {
  const title = piece.name + ' · not worn yet'
  const advice = 'Bought ' + days + ' days ago. Wear it soon or check the return date.'
  return (
    <Tap
      label={title + '. ' + advice}
      on={on}
      style={[row, { gap: 12, backgroundColor: tile, padding: 10, borderRadius: 17, marginTop: 18 }]}
    >
      <View style={{ width: 53, height: 53, borderRadius: 11, backgroundColor: 'white', padding: 4 }}>
        <Photo item={piece} thumbnail />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <T f="s" size={15}>
          {piece.name}
          <T f="s" size={15} color={accent}>
            {' '}
            · not worn yet
          </T>
        </T>
        <T size={13} color={muted} style={{ lineHeight: 18 }}>
          {advice}
        </T>
      </View>
      <ChevronRight size={17} color={muted} />
    </Tap>
  )
}
