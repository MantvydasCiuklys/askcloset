import React, { useRef, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowLeft, Box, Camera, Film, Video } from 'lucide-react-native'
import { freshData } from './stylist'
import { Action, Photo, SheetFooter, T, Tap, accent, center, lilac, muted, row, spread } from './ui'
import { VideoPrivacy } from './ScanFrames.web'
import { cameraOptions } from './cameraOptions'
import { GuidedTurn } from './GuidedTurn.web'
import { VideoReview } from './VideoReview.web'
import type { VideoCaptureProps } from './VideoCapture'

export type { VideoCaptureProps, TurnDraft } from './VideoCapture'

const sweater = freshData().items.find((item) => item.id === 'knit')!

function OrbitGuide() {
  const { height } = useWindowDimensions()
  const size = height < 720 ? 88 : 144
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Move your camera to the right in a full circle around the garment"
      style={[center, { borderRadius: 18, backgroundColor: lilac, height: size, overflow: 'hidden' }]}
    >
      <div style={{ position: 'relative', width: size * 1.94, height: size }}>
        <svg aria-hidden viewBox="0 0 280 144" width="100%" height="100%">
          <ellipse
            cx="140"
            cy="82"
            rx="114"
            ry="40"
            fill="none"
            stroke="#ab8ddb"
            strokeWidth="1.6"
            strokeDasharray="5 6"
          />
          <ellipse cx="140" cy="108" rx="39" ry="4" fill="#dccdf1" />
          <path
            d="M136 12a4 4 0 1 1 6 3l-2 2v3l-26 13m26-13 26 13"
            fill="none"
            stroke="#704e92"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <View style={{ position: 'absolute', top: '15%', left: '32%', width: '36%', height: '58%' }}>
          <Photo item={sweater} shadow />
        </View>
        <svg
          aria-hidden
          viewBox="0 0 280 144"
          width="100%"
          height="100%"
          style={{ position: 'absolute', inset: 0 }}
        >
          <path
            d="M26 82c0 22 51 40 114 40s114-18 114-40"
            fill="none"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M246 89l8-10 6 11"
            fill="none"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <View
          style={[
            center,
            {
              position: 'absolute',
              bottom: '5%',
              left: '26%',
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: accent,
              borderWidth: 2,
              borderColor: 'white',
            },
          ]}
        >
          <Camera size={17} color="white" />
        </View>
      </div>
    </View>
  )
}

export function VideoCapture({
  onFrames,
  cancel,
  sample,
  resume,
  restore,
  canUseFrame,
}: VideoCaptureProps) {
  const { width, height } = useWindowDimensions()
  const { phone, live } = cameraOptions(width)
  const library = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const clip = resume && 'file' in resume ? resume : undefined
  const liveDraft = resume && 'view' in resume ? resume : undefined
  const [guided, guide] = useState(!!liveDraft)
  const [file, choose] = useState<File | undefined>(clip?.file)
  const [error, warn] = useState('')
  function selected(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0]
    event.target.value = ''
    if (!next) return
    if (!next.size) return warn('This file is empty. Choose another video.')
    if (!next.type.startsWith('video/') && !/\.(mp4|mov|webm|m4v|3gp)$/i.test(next.name))
      return warn('Choose a video from your camera or library.')
    warn('')
    guide(false)
    choose(next)
  }
  if (file)
    return (
      <VideoReview
        file={file}
        resume={clip?.file === file ? clip : undefined}
        restore={restore}
        onFrames={onFrames}
        canUseFrame={canUseFrame}
        change={(message) => {
          choose(undefined)
          warn(message ?? '')
        }}
      />
    )
  return (
    <>
      <input
        hidden
        ref={camera}
        type="file"
        accept="video/*"
        capture="environment"
        onChange={selected}
      />
      <input hidden ref={library} type="file" accept="video/*" onChange={selected} />
      {guided ? (
        <GuidedTurn
          resume={liveDraft}
          restore={restore}
          back={() => guide(false)}
          fallback={() => {
            guide(false)
            camera.current?.click()
          }}
          onFrames={onFrames}
          canUseFrame={canUseFrame}
        />
      ) : (
        <>
          {height >= 625 && <OrbitGuide />}
          <View style={{ gap: 10 }}>
            <View style={{ gap: 5 }}>
              <T f="s" size={18}>
                One garment, one full turn
              </T>
              <T
                color={muted}
                size={height < 720 ? 14 : 15}
                style={{ lineHeight: height < 720 ? 19 : 21 }}
              >
                Hang one unworn piece against a plain, contrasting backdrop. Keep people out of view.
                Film only where allowed.
              </T>
            </View>
            <View style={{ gap: 5 }}>
              <T f="s" size={16}>
                Film for 10–20 seconds
              </T>
              <T
                color={muted}
                size={height < 720 ? 14 : 15}
                style={{ lineHeight: height < 720 ? 19 : 21 }}
              >
                Start and end in front. Keep your phone level. Walk to your right or turn the hanger so
                the front moves left on screen.
              </T>
            </View>
          </View>
          <View style={[spread, { gap: 8, flexWrap: 'wrap' }]}>
            <Tap label="Back" on={cancel} style={[row, { gap: 6, minHeight: 40 }]}>
              <ArrowLeft color={muted} size={16} />
              <T color={muted} f="m" size={14}>
                Back
              </T>
            </Tap>
            {sample && (
              <Tap label="See a 3D example" on={sample} style={[row, { gap: 7, minHeight: 40 }]}>
                <Box color={accent} size={17} />
                <T color={accent} f="s" size={14}>
                  See a 3D example
                </T>
              </Tap>
            )}
          </View>
          <SheetFooter>
            <View style={{ gap: 12 }}>
              {!!error && (
                <View accessibilityRole="alert">
                  <T color="#904530" size={14}>
                    {error}
                  </T>
                </View>
              )}
              <VideoPrivacy />
              <View style={[row, { gap: 9 }]}>
                {phone && (
                  <Action
                    icon={Video}
                    label={live ? 'Guided scan' : 'Record video'}
                    caption={width < 365 ? (live ? 'Guided scan' : 'Record') : undefined}
                    on={() => {
                      warn('')
                      if (live) guide(true)
                      else camera.current?.click()
                    }}
                    style={{ flex: 1, paddingHorizontal: 4 }}
                  />
                )}
                <Action
                  icon={Film}
                  label="Choose video"
                  caption={width < 365 ? 'Choose' : undefined}
                  on={() => library.current?.click()}
                  secondary={phone}
                  style={{ flex: 1, paddingHorizontal: 4 }}
                />
              </View>
            </View>
          </SheetFooter>
        </>
      )}
    </>
  )
}
