import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Crop, Pencil } from 'lucide-react-native'
import type { Piece } from './stylist'
import { canCrop, type Capture } from './capture'
import { Action, Photo, T, Tap, accent, center, line, muted, row, tile } from './ui'

export function IdentifyFind({
  shot,
  choice,
  edit,
  confirm,
}: {
  shot: Capture
  choice: NonNullable<Piece['tagSuggestion']>
  edit: (crop?: boolean) => void
  confirm: (tag: Pick<Piece, 'name' | 'category'>) => void
}) {
  const { width: w, height: h } = useWindowDimensions()
  const tiny = w < 380
  const crop = canCrop(shot)
  return (
    <View style={{ maxWidth: 550, width: '100%', alignSelf: 'center', gap: 15, paddingTop: 6 }}>
      <View style={{ gap: 6 }}>
        <T f="h" size={tiny ? 25 : 30}>
          Which item is it?
        </T>
        <T color={muted} style={{ lineHeight: 21 }}>
          {crop
            ? 'If more than one item is visible, crop the photo first. Otherwise, confirm the closest description.'
            : 'Choose the closest description before we compare this piece with your wardrobe.'}
        </T>
      </View>
      <View
        style={[
          center,
          {
            padding: 13,
            height: Math.min(tiny ? 164 : 238, h * 0.26),
            backgroundColor: tile,
            borderRadius: 18,
          },
        ]}
      >
        <Photo item={shot.piece} shadow />
      </View>
      <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
        {[shot.piece, choice].map((tag) => (
          <Tap
            key={tag.name}
            label={'Confirm ' + tag.name}
            on={() => confirm(tag)}
            style={[
              center,
              {
                flexGrow: 1,
                flexBasis: 120,
                minHeight: 52,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: line,
                paddingHorizontal: 9,
              },
            ]}
          >
            <T f="s" size={15} style={{ textAlign: 'center' }}>
              {tag.name}
            </T>
          </Tap>
        ))}
      </View>
      {crop && <Action label="Crop to one piece" icon={Crop} on={() => edit(true)} />}
      <Tap label="Correct details" on={() => edit()} style={[center, row, { gap: 7, minHeight: 42 }]}>
        <Pencil size={16} color={accent} />
        <T f="s" color={accent}>
          Edit details
        </T>
      </Tap>
    </View>
  )
}
