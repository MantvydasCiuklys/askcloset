import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Download, Film, RefreshCw, Share2 } from 'lucide-react-native'
import type { SpinProps } from './SpinExport'
import { useReducedMotion } from './motion'
import { downloadFile } from './scanService'
import { holdSpinViewer } from './spinSession'
import { SpinExportPlayer } from './SpinExportPlayer.web'
import { spinVideo, type SpinMovie } from './spinVideo'
import { Action, Sheet, SheetFooter, T, Tap, accent, center, lilac, muted, row, tile } from './ui'

type Preview = SpinMovie & { url: string; shareFile?: File }

function shareableVideo({ file, extension }: SpinMovie) {
  try {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return
    const video = new File([file], 'AskCloset-360.' + extension, { type: file.type, lastModified: 0 })
    if (navigator.canShare({ files: [video] })) return video
  } catch {
    // Some browsers block file sharing. The local download still works.
  }
}

function VideoPreview({ movie, name }: { movie: Preview; name: string }) {
  const [issue, warn] = useState<'download' | 'share'>()
  const [sharing, setSharing] = useState(false)

  async function share() {
    if (!movie.shareFile || sharing) return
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
    <>
      <SpinExportPlayer
        key={movie.url}
        name={name}
        url={movie.url}
        size={movie.file.size}
        warning={!!issue}
      />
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
  )
}

function SpinSheet({ bytes, name, close }: SpinProps & { close: () => void }) {
  const [percent, progress] = useState(0)
  const [movie, ready] = useState<Preview>()
  const [error, fail] = useState<'failed' | 'interrupted'>()
  const [attempt, retry] = useState(0)
  const active = useRef<AbortController | null>(null)
  const reduced = useReducedMotion()
  useLayoutEffect(holdSpinViewer, [])
  useEffect(() => {
    const task = new AbortController()
    const { signal } = task
    active.current = task
    ready(undefined)
    fail(undefined)
    progress(0)
    let url: string | undefined
    function interrupt() {
      if (signal.aborted) return
      task.abort()
      fail('interrupted')
    }
    function visibility() {
      if (document.hidden) interrupt()
    }
    async function render() {
      if (document.hidden) return interrupt()
      document.addEventListener('visibilitychange', visibility, { signal })
      window.addEventListener('pagehide', interrupt, { signal })
      try {
        const result = await spinVideo(bytes, signal, (value) => {
          if (!signal.aborted) progress(value)
        })
        if (signal.aborted) return
        url = URL.createObjectURL(result.file)
        ready({ ...result, url, shareFile: shareableVideo(result) })
      } catch {
        if (!signal.aborted) fail('failed')
      } finally {
        document.removeEventListener('visibilitychange', visibility)
        window.removeEventListener('pagehide', interrupt)
      }
    }
    void render()
    return () => {
      task.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [attempt, bytes])

  function dismiss() {
    active.current?.abort()
    close()
  }

  return (
    <Sheet title="360° video" close={dismiss} width={460}>
      {movie ? (
        <VideoPreview movie={movie} name={name} />
      ) : error ? (
        <>
          <View accessibilityRole="alert" style={{ gap: 8 }}>
            <T f="s" size={17}>
              {error === 'interrupted'
                ? 'Export stopped when you left.'
                : 'This browser couldn’t create a video.'}
            </T>
            <T color={muted} style={{ lineHeight: 21 }}>
              {error === 'interrupted'
                ? 'Your model is unchanged. Keep this window open when you try again.'
                : 'Your 3D view is still available. You can download the model or try making the video again.'}
            </T>
          </View>
          <SheetFooter>
            <View style={{ gap: 10 }}>
              <Action icon={RefreshCw} label="Try again" on={() => retry(attempt + 1)} />
              <Action label="Back to 3D view" secondary on={dismiss} />
            </View>
          </SheetFooter>
        </>
      ) : (
        <>
          <View style={{ gap: 14 }}>
            <View style={[row, { gap: 10 }]}>
              <View
                aria-hidden
                style={[center, { borderRadius: 12, width: 40, height: 40, backgroundColor: lilac }]}
              >
                {!reduced && (!percent || percent === 99) ? (
                  <ActivityIndicator color={accent} />
                ) : (
                  <Film size={20} color={accent} />
                )}
              </View>
              <T f="s" size={17} style={{ flex: 1 }}>
                {!percent ? 'Preparing video' : percent === 99 ? 'Finishing video' : 'Making your video'}
              </T>
              <T f="s" size={16} color={accent}>
                {percent}%
              </T>
            </View>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Video progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              style={{ height: 6, backgroundColor: tile, width: '100%', borderRadius: 4 }}
            >
              <View
                style={{ backgroundColor: accent, width: `${percent}%`, height: 6, borderRadius: 4 }}
              />
            </View>
          </View>
          <T color={muted} style={{ lineHeight: 21 }}>
            Keep this window open. This six-second spin shows only the model. Your footage and camera
            background stay private.
          </T>
          <SheetFooter>
            <Action label="Cancel video" secondary on={dismiss} />
          </SheetFooter>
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
