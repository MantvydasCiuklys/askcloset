import React, { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Download, Film, RefreshCw, Share2 } from 'lucide-react-native'
import type { SpinProps } from './SpinExport'
import type { SpinMovie } from './spinVideo'
import { downloadFile } from './scanService'
import { Action, Sheet, SheetFooter, T, Tap, accent, center, muted, row, tile } from './ui'

function shareableVideo({ file, extension }: SpinMovie) {
  try {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return
    const video = new File([file], 'AskCloset-360.' + extension, { type: file.type, lastModified: 0 })
    if (navigator.canShare({ files: [video] })) return video
  } catch {
    // Some browsers block file sharing. The local download still works.
  }
}

function SpinSheet({ bytes, name, close }: SpinProps & { close: () => void }) {
  const [percent, progress] = useState(0)
  const [movie, ready] = useState<SpinMovie & { url: string; shareFile?: File }>()
  const [failed, fail] = useState(false)
  const [issue, warn] = useState<'download' | 'share'>()
  const [sharing, setSharing] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const task = new AbortController()
    let url: string | undefined
    async function render() {
      try {
        const { spinVideo } = await import('./spinVideo')
        const result = await spinVideo(bytes, task.signal, (value) => {
          if (!task.signal.aborted) progress(value)
        })
        if (task.signal.aborted) return
        url = URL.createObjectURL(result.file)
        ready({ ...result, url, shareFile: shareableVideo(result) })
      } catch {
        if (!task.signal.aborted) fail(true)
      }
    }
    void render()
    return () => {
      task.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [attempt, bytes])

  async function share() {
    if (!movie?.shareFile || sharing) return
    setSharing(true)
    warn(undefined)
    try {
      await navigator.share({ files: [movie.shareFile] })
    } catch (error) {
      if ((error as DOMException | undefined)?.name !== 'AbortError') warn('share')
    } finally {
      setSharing(false)
    }
  }

  return (
    <Sheet title="360° video" close={close} width={460}>
      {movie ? (
        <>
          <video
            aria-label="One full turn of the 3D model"
            autoPlay
            muted
            playsInline
            loop
            controls
            src={movie.url}
            style={{
              width: '100%',
              aspectRatio: '1',
              maxHeight: '42vh',
              borderRadius: 18,
              backgroundColor: '#F7F5F2',
            }}
          />
          <View style={{ gap: 4 }}>
            <T f="s" size={17} lines={2}>
              {name || 'Scanned garment'}
            </T>
            <T color={muted} size={14}>
              6 seconds · 720 × 720 · {(movie.file.size / 1000000).toFixed(1)} MB
            </T>
          </View>
          <SheetFooter>
            {issue && (
              <View accessibilityRole="alert" style={{ marginBottom: 10 }}>
                <T color="#914029" size={14}>
                  {issue === 'share'
                    ? 'Couldn’t share. Try downloading instead.'
                    : 'Check browser download permissions and try again.'}
                </T>
              </View>
            )}
            <View style={[row, { gap: 10 }]}>
              <Action
                label={'Download ' + movie.extension.toUpperCase()}
                icon={Download}
                style={{ flex: 1, gap: 6, paddingHorizontal: 8 }}
                on={() => {
                  try {
                    downloadFile(movie.file, (name || 'AskCloset') + ' - 360', movie.extension)
                    warn(undefined)
                  } catch {
                    warn('download')
                  }
                }}
              />
              {movie.shareFile && (
                <Action
                  secondary
                  label="Share video"
                  caption="Share"
                  icon={Share2}
                  style={{ width: '34%', gap: 6, paddingHorizontal: 8 }}
                  disabled={sharing}
                  on={share}
                />
              )}
            </View>
          </SheetFooter>
        </>
      ) : failed ? (
        <>
          <T f="s" size={17}>
            This browser couldn’t create a video.
          </T>
          <T color={muted} style={{ lineHeight: 21 }}>
            Your 3D view is still available. You can download the model or try making the video again.
          </T>
          <Action
            icon={RefreshCw}
            label="Try again"
            on={() => {
              progress(0)
              fail(false)
              retry(attempt + 1)
            }}
          />
          <Action label="Back to 3D view" secondary on={close} />
        </>
      ) : (
        <>
          <View style={[center, { gap: 15, paddingVertical: 12 }]}>
            <ActivityIndicator size="large" color={accent} />
            <T f="s" size={17}>
              Making your video · {percent}%
            </T>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Video progress"
              accessibilityValue={{ min: 0, max: 100, now: percent }}
              style={{ height: 6, backgroundColor: tile, width: '100%', borderRadius: 4 }}
            >
              <View
                style={{ backgroundColor: accent, width: `${percent}%`, height: 6, borderRadius: 4 }}
              />
            </View>
          </View>
          <T color={muted} style={{ lineHeight: 21 }}>
            Your device is making a six-second spin from the model. Your original video and camera
            background stay private.
          </T>
          <Action label="Cancel video" secondary on={close} />
        </>
      )}
    </Sheet>
  )
}

export function SpinExport(props: SpinProps) {
  const [open, show] = useState(false)
  if (typeof VideoEncoder === 'undefined' || typeof WebGL2RenderingContext === 'undefined') return null
  return (
    <>
      <Tap
        label="Save 360° video"
        on={() => show(true)}
        style={[row, center, { gap: 6, minHeight: 44 }]}
      >
        <Film size={17} color={accent} />
        <T f="s" color={accent} size={14}>
          Save video
        </T>
      </Tap>
      {open && <SpinSheet {...props} close={() => show(false)} />}
    </>
  )
}
