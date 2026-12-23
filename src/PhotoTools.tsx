import React from 'react'
import { Platform, View } from 'react-native'
import {
  Crop as CropIcon,
  Eraser,
  Image as Picture,
  ImagePlus,
  Pencil,
  RotateCcw,
  Scissors,
} from 'lucide-react-native'
import { canCrop, type Capture } from './capture'
import type { Piece } from './stylist'
import { T, Tap, accent, center, muted, row, tile } from './ui'

type IssueProps = {
  source: Capture
  // The name field sits above this message during a quick review.
  nameFirst?: boolean
  compact?: boolean
  retry?: () => void
  describe?: () => void
}

export function PhotoIssue({ source, nameFirst, compact, retry, describe }: IssueProps) {
  return (
    <View style={{ gap: 5, marginTop: compact ? -8 : undefined }}>
      <T f="s">{source.issue === 'service' ? 'Photo analysis is unavailable' : 'Check this photo'}</T>
      <T color={muted} size={14} style={{ lineHeight: 20 }}>
        {source.cutoutOnly
          ? 'We couldn’t isolate a garment. Crop around one piece and leave faces outside the frame.'
          : nameFirst
            ? 'Crop or keep the whole photo.'
            : source.issue === 'service' && retry
              ? 'Try again, or enter the details below. Saving keeps the entire image shown.'
              : 'Crop one item or enter its details below. Saving keeps the entire image shown.'}
      </T>
      {!!source.issue && retry && (
        <View style={[row, { gap: 18, flexWrap: 'wrap' }]}>
          <Tap label="Retry analysis" on={retry} style={[row, { gap: 6, minHeight: 42 }]}>
            <RotateCcw size={16} color={accent} />
            <T f="s" size={14} color={accent}>
              Retry analysis
            </T>
          </Tap>
          {describe && (
            <Tap label="Describe an item" on={describe} style={[row, { gap: 6, minHeight: 42 }]}>
              <Pencil size={16} color={accent} />
              <T f="s" size={14} color={accent}>
                Describe instead
              </T>
            </Tap>
          )}
        </View>
      )}
    </View>
  )
}

type Props = {
  draft: Piece
  source: Capture
  clean?: string
  uncut?: string
  crop: () => void
  refine: () => void
  show: (photo: string) => void
  change?: () => void
}

export function PhotoTools({ draft, source, clean, uncut, crop, refine, show, change }: Props) {
  return (
    <View style={{ gap: 10, marginTop: -9 }}>
      <View style={[row, { gap: 4 }]}>
        {[
          {
            label: 'Crop photo',
            caption: 'Crop',
            icon: CropIcon,
            action: canCrop(source) ? crop : undefined,
          },
          {
            label: 'Refine edges',
            caption: 'Retouch',
            icon: Eraser,
            action: Platform.OS === 'web' && clean && draft.photo === clean ? refine : undefined,
          },
          {
            label: 'Toggle background',
            caption: draft.photo === clean ? 'Original' : 'Cutout',
            icon: draft.photo === clean ? Picture : Scissors,
            action:
              clean && uncut && !source.cutoutOnly
                ? () => show(draft.photo === clean ? uncut : clean)
                : undefined,
          },
          {
            label: 'Choose another photo',
            caption: 'Change',
            icon: ImagePlus,
            action: change,
          },
        ].map(
          ({ label, caption, icon: Icon, action }) =>
            action && (
              <Tap
                key={label}
                label={label}
                style={[center, { flex: 1, gap: 5, minHeight: 55, borderRadius: 11 }]}
                on={action}
                hover={{ backgroundColor: tile }}
              >
                <Icon size={18} color={accent} />
                <T f="s" size={13} color={accent}>
                  {caption}
                </T>
              </Tap>
            ),
        )}
      </View>
      {!!clean && draft.photo !== clean && (
        <T color={muted} size={14} style={{ lineHeight: 20 }}>
          You’ll save the background too. Tap Cutout to remove it.
        </T>
      )}
    </View>
  )
}
