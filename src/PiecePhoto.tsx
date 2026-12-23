import React from 'react'
import { View } from 'react-native'
import { RotateCcw, RotateCw } from 'lucide-react-native'
import type { SimilarPhoto } from './batchDuplicates'
import { SimilarPhotos } from './BatchReview'
import type { Capture } from './capture'
import type { Piece } from './stylist'
import { Photo, T, Tap, accent, lilac, muted, row, tile } from './ui'
import type { PieceDraft } from './usePieceDraft'

type Props = {
  draft: Piece
  clean?: string
  undo: PieceDraft['undo']
  undoPhoto: () => void
  comparison?: SimilarPhoto
  // The row of this piece in its batch.
  editing?: number
  compact?: boolean
  // A phone on its side, where the picture would push the form out of view.
  short?: boolean
}

export function PiecePhoto({
  draft,
  clean,
  undo,
  undoPhoto,
  comparison,
  editing,
  compact,
  short,
}: Props) {
  return comparison && editing !== undefined ? (
    <View style={{ gap: 9 }}>
      <SimilarPhotos previous={comparison} item={draft} number={editing + 1} />
      <T size={14} color={muted}>
        If both show the same piece, skip the one on the right.
      </T>
    </View>
  ) : (
    <View
      style={{
        backgroundColor: tile,
        height: short ? 84 : compact ? 116 : 174,
        borderRadius: 17,
        padding: compact || short ? 7 : 12,
        marginTop: compact ? -8 : undefined,
      }}
    >
      <Photo key={draft.photo} item={draft} shadow={!!clean && draft.photo === clean} />
      {undo && (
        <Tap
          label={'Undo ' + undo.kind}
          on={undoPhoto}
          style={[
            row,
            {
              position: 'absolute',
              right: 7,
              top: 7,
              gap: 5,
              paddingHorizontal: 10,
              borderRadius: 19,
              backgroundColor: 'white',
              minHeight: 38,
            },
          ]}
        >
          <RotateCcw size={14} color={accent} />
          <T color={accent} f="s" size={13}>
            Undo
          </T>
        </Tap>
      )}
    </View>
  )
}

export function TurnPhoto({ upright, rotate }: { upright: Capture['upright']; rotate: () => void }) {
  const turnLabel = upright === 2 ? 'Rotate 180°' : upright === 3 ? 'Rotate left' : 'Rotate right'
  return (
    <Tap
      label={turnLabel}
      on={rotate}
      style={[
        row,
        {
          minHeight: 46,
          paddingHorizontal: 12,
          borderRadius: 13,
          gap: 7,
          backgroundColor: lilac,
          marginTop: -8,
        },
      ]}
    >
      <T f="m" size={14} style={{ flex: 1 }}>
        {upright === 2 ? 'Looks upside down?' : 'Looks sideways?'}
      </T>
      {upright === 3 ? <RotateCcw size={16} color={accent} /> : <RotateCw size={16} color={accent} />}
      <T f="s" size={14} color={accent}>
        {turnLabel}
      </T>
    </Tap>
  )
}
