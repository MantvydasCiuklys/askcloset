import React from 'react'
import { View } from 'react-native'
import { Box, Video } from 'lucide-react-native'
import type { FullTurn } from './videoFrames'
import { Action, T, accent, center, muted } from './ui'

// A local file handle and trim selection live only inside the open scan sheet.
// The server receives the sampled images, never this draft.
// Undefined means the default direction. A deliberate choice of either
// direction always takes precedence over an on-device suggestion.
type CapturedTurn = {
  frames: string[]
  reverse?: boolean
  // When set, analyze only this frame and return to it on cancellation.
  photoIndex?: number
}
export type GuidedDraft = CapturedTurn & { view: number }
export type ClipDraft = CapturedTurn & {
  file: File
  turn: FullTurn
  edit?: 'balance' | 'trim' | 'crop'
}
export type TurnDraft = GuidedDraft | ClipDraft
export type VideoCaptureProps = {
  resume?: TurnDraft
  restore?: () => void
  canUseFrame?: boolean
  onFrames: (draft: TurnDraft) => void
  cancel: () => void
  sample?: () => void
}

export function VideoCapture({ cancel, sample }: VideoCaptureProps) {
  return (
    <>
      <View style={[center, { gap: 12, paddingVertical: 12 }]}>
        <Video size={28} color={accent} />
        <T size={17} f="s">
          Scan a garment on the web
        </T>
        <T color={muted} style={{ textAlign: 'center', lineHeight: 21 }}>
          Open AskCloset in your browser to record or choose a video of one garment.
        </T>
      </View>
      {sample && <Action label="See a 3D example" icon={Box} on={sample} />}
      <Action secondary label="Back" on={cancel} />
    </>
  )
}
