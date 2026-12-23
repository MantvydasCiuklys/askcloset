import React from 'react'
import { View, useWindowDimensions, type GestureResponderHandlers } from 'react-native'
import { ArrowUpRight, ChevronRight, Columns2 } from 'lucide-react-native'
import { fabricLabel } from './fabric'
import { Collage } from './Outfit'
import type { Idea } from './purchase'
import type { Piece } from './stylist'
import { Tap, T, accent, center, ink, lilac, muted, row } from './ui'

// When the shopper and the closet use the exact same stock illustration,
// show that drawing once. Keep both versions of the outfit available.
export function ReferenceLook({
  idea,
  piece,
  owned,
  show,
  inspect,
  handlers,
}: {
  idea: Idea
  piece: Piece
  owned: Piece
  show: (owned: boolean) => void
  inspect: () => void
  handlers: GestureResponderHandlers
}) {
  const { width: w, height: h } = useWindowDimensions()
  const shallow = h < 520
  const small = w < 640 || shallow
  const title = fabricLabel(piece) || piece.style
  // An unknown fabric on either side is no difference to point out.
  const other = fabricLabel(owned) || (piece.material ? title : owned.style)
  const imageHeight = shallow
    ? Math.max(108, h * 0.38)
    : small
      ? Math.min(235, w * 0.5)
      : Math.min(322, w * 0.28)
  return (
    <View
      {...handlers}
      style={{ backgroundColor: lilac, borderRadius: small ? 18 : 22, overflow: 'hidden' }}
    >
      <Tap
        label={'See ' + idea.occasion + ' outfit'}
        on={() => show(false)}
        style={{ padding: small ? 10 : 16 }}
      >
        <View style={[row, { gap: 8, justifyContent: 'space-between' }]}>
          <T f="s" size={small ? 14 : 17} style={{ flex: 1, textAlign: 'left' }} lines={2}>
            {piece.name}
          </T>
          <View
            style={[
              row,
              {
                gap: 5,
                backgroundColor: 'white',
                paddingVertical: 6,
                paddingHorizontal: 10,
                borderRadius: 20,
              },
            ]}
          >
            <T f="s" size={12} color={accent}>
              Outfit idea
            </T>
            <ArrowUpRight color={accent} size={15} />
          </View>
        </View>
        <Collage items={idea.items} style={{ height: imageHeight, backgroundColor: lilac }} />
        <T color={muted} style={{ textAlign: 'center' }} size={12}>
          Example picture. Yours may look a little different.
        </T>
      </Tap>
      <View style={[row, { backgroundColor: '#fbf9ff', alignItems: 'stretch' }]}>
        <Tap
          label="Compare details"
          on={inspect}
          style={[row, center, { flex: 1, gap: 7, padding: 10, minHeight: 48 }]}
        >
          <Columns2 color={accent} size={16} />
          <View style={{ flexShrink: 1, gap: 2 }}>
            <T f="s" size={14} color={ink}>
              Compare details
            </T>
            {title !== other && (
              <T color={muted} size={12}>
                {title} or {other.toLowerCase()}
              </T>
            )}
          </View>
        </Tap>
        <Tap
          label={'Wear yours, ' + idea.occasion + ' outfit'}
          on={() => show(true)}
          style={[
            row,
            center,
            { flex: 1, gap: 4, padding: 10, borderLeftWidth: 1, borderColor: '#ded4ed', minHeight: 48 },
          ]}
        >
          <T f="s" size={14} color={ink} style={{ flexShrink: 1 }}>
            Wear yours
          </T>
          <ChevronRight color={accent} size={16} />
        </Tap>
      </View>
    </View>
  )
}
