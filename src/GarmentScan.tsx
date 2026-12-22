import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, View, useWindowDimensions } from 'react-native'
import { ArrowLeft, Box, Camera, Crop, RefreshCw, Scissors, Video } from 'lucide-react-native'
import { checkTurn, type TurnWarning } from './turnCheck'
import { DirectionAdvice, TurnAdvice } from './TurnAdvice'
import { ScanReview, type ScanEdits } from './ScanReview'
import { ModelPreview } from './ModelPreview'
import { VideoCapture, type TurnDraft } from './VideoCapture'
import { reconstruct, scanIssues, type Scan, type ScanIssue } from './scanService'
import { analyze } from './service'
import type { Piece } from './stylist'
import { Action, Photo, Sheet, T, Tap, accent, center, muted, row, tile } from './ui'

type Props = {
  target?: Piece
  owned: Piece[]
  signIn?: () => void
  close: () => void
  back: () => void
  shopping?: boolean
  usePhoto?: () => void
  save: (piece: Piece, pendingModel?: string) => void
}
type ReviewStage = {
  step: 'review'
  scan: Scan
  source: TurnDraft
  changes?: ScanEdits
}
type Stage =
  | { step: 'start'; resume?: TurnDraft; previous?: ReviewStage }
  | { step: 'sample' }
  | { step: 'working'; source: TurnDraft; photo: boolean; checking?: boolean }
  | { step: 'direction'; source: TurnDraft }
  | { step: 'advice'; source: TurnDraft; warning: TurnWarning }
  | { step: 'problem'; source: TurnDraft; issue: ScanIssue; photoFailed?: boolean }
  | ReviewStage

function Angles({ source, photo }: { source: TurnDraft; photo?: boolean }) {
  const { frames, photoIndex = 0 } = source
  if (photo)
    return (
      <Image
        accessibilityLabel={'Frame ' + (photoIndex + 1) + ' of the turn'}
        source={{ uri: frames[photoIndex] }}
        resizeMode="contain"
        style={{ backgroundColor: tile, width: '100%', height: 138, borderRadius: 12 }}
      />
    )
  return (
    <View style={[row, { gap: 6 }]}>
      {[0, 4, 8, 12].map((i) => (
        <Image
          key={i}
          source={{ uri: frames[i] }}
          resizeMode="contain"
          style={{ backgroundColor: tile, flex: 1, borderRadius: 12, aspectRatio: 0.87 }}
        />
      ))}
    </View>
  )
}

export function GarmentScan({ target, owned, signIn, close, back, save, shopping, usePhoto }: Props) {
  const { width, height } = useWindowDimensions()
  const wide = width >= 520 && height < 510
  const [stage, set] = useState<Stage>({ step: 'start' })
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const adjust = (resume?: TurnDraft, previous?: ReviewStage) => {
    request.current?.abort()
    request.current = null
    set({ step: 'start', resume, previous })
  }
  const start = () => adjust()
  async function scanVideo(source: TurnDraft, mode: 'check' | 'photo' | 'build' = 'check') {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const photo = source.photoIndex !== undefined || mode === 'photo'
    set({ step: 'working', source, photo, checking: !photo && mode === 'check' })
    try {
      if (photo) {
        const piece = await analyze(source.frames[source.photoIndex ?? 0], controller.signal)
        if (!controller.signal.aborted)
          set({
            step: 'review',
            scan: { piece, views: 1, needsDetails: !piece.name },
            source,
          })
        return
      }
      if (mode === 'check') {
        const warning = await checkTurn(source.frames, controller.signal, source.reverse === undefined)
        if (controller.signal.aborted) return
        if (warning === 'right') {
          set({ step: 'direction', source })
          return
        }
        if (warning) {
          set({ step: 'advice', source, warning })
          return
        }
        set({ step: 'working', source, photo: false })
      }
      const result = await reconstruct(source.frames, !!source.reverse, controller.signal)
      if (!controller.signal.aborted) {
        if (result.issue) set({ step: 'problem', source, issue: result.issue })
        else if (target && !result.scan.model) set({ step: 'problem', source, issue: 'shape' })
        // Retain the local selection through review. The user may see a
        // framing or direction issue only after turning the model.
        else set({ step: 'review', scan: result.scan, source })
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        const code = e instanceof Error ? e.message : ''
        const issue = code.includes('(429)') ? 'busy' : code.includes('(422)') ? 'subject' : 'network'
        set({ step: 'problem', source, issue, photoFailed: photo })
      }
    } finally {
      if (request.current === controller) request.current = null
    }
  }
  if (stage.step === 'sample') return <ModelPreview sample close={start} />
  if (stage.step === 'review')
    return (
      <ScanReview
        shopping={shopping}
        scan={stage.scan}
        target={target}
        owned={owned}
        close={close}
        start={start}
        guided={'view' in stage.source}
        photoIndex={stage.source.photoIndex}
        changes={stage.changes}
        adjust={(changes) =>
          adjust(
            'file' in stage.source && stage.source.photoIndex === undefined
              ? { ...stage.source, edit: 'trim' }
              : stage.source,
            stage.scan.model ? { ...stage, changes } : undefined,
          )
        }
        save={save}
      />
    )
  if (stage.step === 'direction')
    return (
      <DirectionAdvice
        frames={stage.source.frames}
        back={() => adjust(stage.source)}
        build={(reverse) => scanVideo({ ...stage.source, reverse }, 'build')}
      />
    )
  if (stage.step === 'advice') {
    const { source, warning } = stage
    const draft = 'file' in source ? source : undefined
    const balance = !!draft && warning === 'pause' && !draft.turn.moments
    const photo = () => {
      if (warning === 'still') return scanVideo(source, 'photo')
      // A partial turn may begin in profile. Let the shopper pick a useful
      // angle before sending any of the frames to the photo service.
      adjust({ ...source, photoIndex: 'view' in source ? source.view : 0 })
    }
    return (
      <TurnAdvice
        warning={warning}
        frames={source.frames}
        close={close}
        retake={start}
        edit={draft ? () => adjust({ ...draft, edit: balance ? 'balance' : 'trim' }) : undefined}
        balance={balance}
        photo={target ? undefined : photo}
        send={() => scanVideo(source, 'build')}
      />
    )
  }
  if (stage.step === 'working') {
    const cancel = () => adjust(stage.source)
    const selected = stage.source.photoIndex
    return (
      <Sheet
        title={stage.photo ? (selected === undefined ? 'Front photo' : 'Selected photo') : '3D scan'}
        close={cancel}
      >
        <Angles source={stage.source} photo={stage.photo} />
        <View accessibilityLiveRegion="polite" style={[center, { paddingVertical: 12, gap: 12 }]}>
          <ActivityIndicator size="large" color={accent} />
          <T f="s" size={18}>
            {stage.checking
              ? 'Checking the views…'
              : stage.photo
                ? 'Separating the garment…'
                : 'Building your 3D view…'}
          </T>
          <T color={muted} style={{ textAlign: 'center', lineHeight: 21 }}>
            {stage.checking
              ? 'Checking the turn on this device.'
              : stage.photo
                ? selected === undefined
                  ? 'We’ll check the first frame for one clear item.'
                  : 'Checking only frame ' + (selected + 1) + ' for one clear item.'
                : 'We’re lining up the outlines and mapping the fabric onto the shape. This can take about a minute.'}
          </T>
        </View>
        <Action label="Cancel" secondary on={cancel} />
      </Sheet>
    )
  }
  if (stage.step === 'problem') {
    const retry = stage.issue === 'busy' || stage.issue === 'limit' || stage.issue === 'network'
    if (stage.source.photoIndex !== undefined) {
      // An interrupted photo can retry just the chosen JPEG. Going back
      // reopens the same frame without a new camera request or upload.
      const backToFrames = () => adjust(stage.source)
      return (
        <Sheet title="Selected photo" close={backToFrames} width={560}>
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
            <View style={wide && { width: '36%', justifyContent: 'center' }}>
              <Angles source={stage.source} photo />
            </View>
            <View style={{ gap: wide ? 6 : 12, flex: wide ? 1 : undefined }}>
              <View style={{ gap: 5 }} accessibilityRole="alert">
                <T size={17} f="s">
                  {retry ? 'Photo check interrupted' : 'Try a clearer frame'}
                </T>
                <T color={muted} size={14} style={{ lineHeight: 19 }}>
                  {stage.issue === 'busy'
                    ? 'The photo check is busy. Try again in a moment.'
                    : retry
                      ? 'Check your connection and retry this frame.'
                      : 'Choose a view with one clear garment.'}
                </T>
              </View>
              {retry && (
                <Action
                  label="Retry selected photo"
                  icon={RefreshCw}
                  on={() => scanVideo(stage.source, 'photo')}
                />
              )}
              <Action label="Choose another frame" icon={Camera} secondary={retry} on={backToFrames} />
              {!retry && <Action label="Choose another video" icon={Video} secondary on={start} />}
            </View>
          </View>
        </Sheet>
      )
    }
    const draft = 'file' in stage.source ? stage.source : undefined
    const crop =
      stage.issue === 'distant' ||
      stage.issue === 'multiple' ||
      (stage.issue === 'clipped' && !!draft?.turn.crop)
    const editable =
      !!draft &&
      !retry &&
      (stage.photoFailed || stage.issue !== 'subject') &&
      (crop || stage.issue !== 'clipped')
    const heading = {
      distant: 'Bring the piece closer',
      multiple: 'Isolate one piece',
      clipped: 'Leave room at the edges',
    }

    return (
      <Sheet title={stage.photoFailed ? 'Front photo' : '3D scan'} close={close}>
        <Angles source={stage.source} photo={stage.photoFailed} />
        <View style={{ gap: 7 }} accessibilityLiveRegion="polite">
          <T size={18} f="s">
            {retry
              ? stage.photoFailed
                ? 'Photo check interrupted'
                : 'Scan interrupted'
              : stage.photoFailed
                ? 'Try a clearer front view'
                : stage.issue === 'distant' || stage.issue === 'multiple' || stage.issue === 'clipped'
                  ? heading[stage.issue]
                  : 'We need a clearer turn'}
          </T>
          <T color={muted} style={{ lineHeight: 22 }}>
            {stage.photoFailed
              ? retry
                ? stage.issue === 'busy'
                  ? 'The photo check is busy. Wait a moment and retry this frame.'
                  : 'Check your connection and retry this frame.'
                : 'We couldn’t isolate a garment in this frame. Look for one clear piece in view.'
              : scanIssues[stage.issue]}
          </T>
        </View>
        <View style={{ gap: 9 }}>
          {retry && (
            <Action
              label={stage.photoFailed ? 'Retry front photo' : 'Retry these views'}
              icon={RefreshCw}
              on={() => scanVideo(stage.source, stage.photoFailed ? 'photo' : 'build')}
            />
          )}
          {editable && (
            <Action
              icon={crop ? Crop : Scissors}
              label={crop ? 'Reframe video' : 'Adjust this video'}
              on={() => adjust(crop ? { ...draft, edit: 'crop' } : draft)}
            />
          )}
          <Action secondary={retry || editable} label="Choose another video" icon={Video} on={start} />
          {!retry &&
            !stage.photoFailed &&
            !target &&
            stage.issue !== 'subject' &&
            stage.issue !== 'multiple' && (
              <Action
                label="Use front photo only"
                icon={Camera}
                secondary
                on={() => scanVideo(stage.source, 'photo')}
              />
            )}
          {usePhoto ? (
            <Action label="Check a photo instead" icon={Camera} secondary on={usePhoto} />
          ) : (
            <Action
              label={target ? 'Back to item' : 'Other ways to add'}
              icon={ArrowLeft}
              secondary
              on={back}
            />
          )}
        </View>
      </Sheet>
    )
  }
  const previous = stage.previous
  const restore = previous ? () => set(previous) : undefined
  return (
    <Sheet title="3D scan" close={restore ?? close} width={574}>
      {signIn ? (
        <>
          <View style={[row, { gap: 16, backgroundColor: tile, padding: 15, borderRadius: 18 }]}>
            <Image
              source={{ uri: '/models/cardigan.png' }}
              resizeMode="contain"
              style={{ width: '36%', height: 112 }}
            />
            <View style={{ flex: 1, gap: 6 }}>
              <T f="s" size={17}>
                Film a full turn
              </T>
              <T color={muted} size={14} style={{ lineHeight: 20 }}>
                Rotate a piece in 3D, save it to your wardrobe or download the model.
              </T>
            </View>
          </View>
          <T color={muted} style={{ lineHeight: 21 }}>
            Sign in to scan your own clothes. You can try the example first.
          </T>
          <Action icon={Box} label="See a 3D example" on={() => set({ step: 'sample' })} />
          <Action secondary label="Sign in to scan" on={signIn} />
          <Tap label="Back" style={[row, center, { gap: 7, minHeight: 42 }]} on={back}>
            <ArrowLeft size={17} color={accent} />
            <T f="s" color={accent}>
              Back
            </T>
          </Tap>
        </>
      ) : (
        <>
          {target && (
            <View style={[row, { gap: 10 }]}>
              <View style={{ width: 36, height: 42 }}>
                <Photo item={target} />
              </View>
              <T f="s" style={{ flex: 1 }}>
                {target.name}
              </T>
            </View>
          )}
          <VideoCapture
            cancel={back}
            sample={() => set({ step: 'sample' })}
            resume={stage.resume}
            restore={restore}
            canUseFrame={!target && !previous}
            onFrames={scanVideo}
          />
        </>
      )}
    </Sheet>
  )
}
