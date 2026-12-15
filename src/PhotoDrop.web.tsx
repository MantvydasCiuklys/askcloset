import React, { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { ImagePlus } from 'lucide-react-native'
import { requirePhotoAccount } from './service'
import { captureFile } from './capture'
import type { PhotoDropProps } from './PhotoDrop'
import { T, accent, center, lilac, muted, paper } from './ui'

function editing(node: EventTarget | null) {
  return (
    node instanceof HTMLElement &&
    (node.isContentEditable || node.closest('input,textarea,select,[role="textbox"]'))
  )
}

function fileDrag(e: DragEvent) {
  return e.dataTransfer?.types.includes('Files')
}

export function PhotoDrop(props: PhotoDropProps) {
  const callbacks = useRef(props)
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    callbacks.current = props
    if (!props.enabled) setDragging(false)
  }, [props])

  useEffect(() => {
    let disposed = false
    let busy = false
    let depth = 0

    function available(e: Event) {
      return (
        callbacks.current.enabled &&
        !busy &&
        !editing(e.target) &&
        !editing(document.activeElement) &&
        !document.querySelector('[aria-modal="true"], [role="dialog"]')
      )
    }

    async function read(files: FileList) {
      if (!requirePhotoAccount()) return
      const file = files[0]
      if (files.length > 1) return callbacks.current.onError('Check one image at a time.')
      if (!file?.size || !/^image\/(png|jpeg|webp|avif)$/i.test(file.type))
        return callbacks.current.onError('Choose a JPEG, PNG, WebP or AVIF image.')
      busy = true
      callbacks.current.onStart()
      try {
        const shot = await captureFile(file, (uri) => {
          if (!disposed) callbacks.current.preview(uri)
        })
        if (!disposed) callbacks.current.onPhoto(shot)
      } catch {
        if (!disposed) callbacks.current.onError('Couldn’t open that photo. Try a JPEG or PNG.')
      } finally {
        busy = false
      }
    }

    function paste(e: ClipboardEvent) {
      if (e.defaultPrevented || !available(e)) return
      // Only accept file bytes passed with this gesture. Never read text,
      // fetch a clipboard URL or ask for background clipboard access.
      const files = e.clipboardData?.files
      if (!files?.length || !files[0].type.startsWith('image/')) return
      e.preventDefault()
      void read(files)
    }
    function reset() {
      depth = 0
      setDragging(false)
    }
    function enter(e: DragEvent) {
      if (!fileDrag(e)) return
      depth++
      if (available(e)) setDragging(true)
    }
    function over(e: DragEvent) {
      if (!fileDrag(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = available(e) ? 'copy' : 'none'
    }
    function leave(e: DragEvent) {
      if (fileDrag(e) && --depth <= 0) reset()
    }
    function drop(e: DragEvent) {
      reset()
      if (e.defaultPrevented || !fileDrag(e)) return
      // Prevent the browser from navigating away with an unsaved check.
      e.preventDefault()
      if (available(e) && e.dataTransfer?.files.length) void read(e.dataTransfer.files)
    }

    window.addEventListener('paste', paste)
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragend', reset)
    window.addEventListener('drop', drop)
    window.addEventListener('blur', reset)
    return () => {
      disposed = true
      window.removeEventListener('paste', paste)
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragend', reset)
      window.removeEventListener('drop', drop)
      window.removeEventListener('blur', reset)
    }
  }, [])
  if (!dragging || !props.enabled) return null
  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        pointerEvents: 'none',
        background: 'rgba(40,31,49,.33)',
      }}
    >
      <View
        style={[
          center,
          {
            padding: 28,
            width: '100%',
            maxWidth: 420,
            gap: 12,
            backgroundColor: paper,
            borderRadius: 24,
            borderColor: accent,
            borderWidth: 2,
            borderStyle: 'dashed',
          },
        ]}
      >
        <View style={[center, { width: 58, height: 58, borderRadius: 30, backgroundColor: lilac }]}>
          <ImagePlus size={27} color={accent} strokeWidth={1.7} />
        </View>
        <T f="h" size={26} style={{ textAlign: 'center' }}>
          Drop a photo to check
        </T>
        <T color={muted} style={{ textAlign: 'center' }}>
          Use one product photo or screenshot.
        </T>
      </View>
    </div>
  )
}
