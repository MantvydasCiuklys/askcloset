import React from 'react'
import { Image, View } from 'react-native'
import { ArrowLeft, ArrowRight, Box, Camera, Scissors, Video } from 'lucide-react-native'
import { Action, Sheet, T, muted, row, tile } from './ui'
import type { TurnWarning } from './turnCheck'

const tips = {
  still: ['Very little movement', 'Keep the camera level and show the whole piece from every side.'],
  return: [
    'Did you turn back?',
    'The same views seem to repeat in reverse. Move in one direction until you reach the front again.',
  ],
  twice: ['More than one turn?', 'The views seem to repeat. Keep just one turn from front to front.'],
  end: [
    'Check the last view',
    'The start and end look different. Both should show the same front view.',
  ],
  pause: [
    'Did you pause?',
    'Several frames look alike. A steadier pace helps show both sides of the garment.',
  ],
}

type Props = {
  warning: TurnWarning
  frames: string[]
  close: () => void
  edit?: () => void
  balance: boolean
  retake: () => void
  photo?: () => void
  send: () => void
}

export function TurnAdvice({ warning, frames, close, edit, balance, retake, photo, send }: Props) {
  const [heading, detail] = tips[warning]
  const trim = edit && (balance || warning === 'twice' || warning === 'end')
  return (
    <Sheet title="Check your turn" close={close}>
      <View style={[row, { gap: 6 }]}>
        {['Start', '¼', 'Halfway', '¾', 'End'].map((label, i) => (
          <View key={i} style={{ flex: 1, gap: 6 }}>
            <Image
              source={{ uri: frames[4 * i] }}
              resizeMode="contain"
              style={{ backgroundColor: tile, borderRadius: 10, aspectRatio: 0.76, width: '100%' }}
            />
            <T color={muted} f="m" size={12} style={{ textAlign: 'center' }}>
              {label}
            </T>
          </View>
        ))}
      </View>
      <View style={{ gap: 7 }} accessibilityLiveRegion="polite">
        <T f="s" size={18}>
          {heading}
        </T>
        <T color={muted} style={{ lineHeight: 21 }}>
          {balance
            ? 'A few views look repeated. Try balancing the timing to pick frames around the pause.'
            : detail}
        </T>
        <T color={muted} size={14}>
          Your frames are still on this device.
        </T>
      </View>
      <View style={{ gap: 9 }}>
        {trim && <Action label={balance ? 'Review timing' : 'Adjust trim'} icon={Scissors} on={edit} />}
        <Action label="Choose another video" icon={Video} on={retake} secondary={!!trim} />
        {photo && (
          <Action
            label={warning === 'still' ? 'Use front photo only' : 'Choose one photo'}
            secondary
            on={photo}
            icon={Camera}
          />
        )}
        <Action label="Send 17 frames anyway" icon={Box} on={send} secondary />
      </View>
    </Sheet>
  )
}

// Ask only on a confident disagreement with the default. A choice here
// both confirms the direction and starts the requested reconstruction.
export function DirectionAdvice({
  frames,
  back,
  build,
}: {
  frames: string[]
  back: () => void
  build: (reverse: boolean) => void
}) {
  return (
    <Sheet title="Check the direction" close={back} width={506}>
      <View style={[row, { gap: 7 }]}>
        {['Start', 'Next', 'Then'].map((label, index) => (
          <View key={label} style={{ flex: 1, gap: 6 }}>
            <Image
              accessibilityLabel={'View ' + (index + 1)}
              source={{ uri: frames[index] }}
              resizeMode="contain"
              style={{ backgroundColor: tile, borderRadius: 12, aspectRatio: 0.9, width: '100%' }}
            />
            <T color={muted} size={13} style={{ textAlign: 'center' }}>
              {label}
            </T>
          </View>
        ))}
      </View>
      <View style={{ gap: 6 }}>
        <T size={17} f="s">
          Did the front move right?
        </T>
        <T color={muted} style={{ lineHeight: 21 }}>
          Follow a button or seam across these frames. The direction tells us which side is which.
        </T>
      </View>
      <View style={{ gap: 10 }}>
        <T color={muted} size={14} style={{ lineHeight: 19 }}>
          Choose a direction to send the 17 frames and build your model.
        </T>
        <Action label="Front moved right" icon={ArrowRight} on={() => build(true)} />
        <Action label="Front moved left" icon={ArrowLeft} secondary on={() => build(false)} />
      </View>
    </Sheet>
  )
}
