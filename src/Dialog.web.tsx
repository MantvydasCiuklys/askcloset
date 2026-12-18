import React, { useLayoutEffect, useRef } from 'react'
import { Modal } from 'react-native'

// React Native Web traps focus within the active portal, but leaves aria-modal
// on the previous one. Hide inactive layers from assistive technology without
// unmounting the editor or losing the element that opened the next dialog.
const layers = new Set<HTMLElement>()
let background: HTMLElement | undefined
let visibility: string | null = null

function syncLayers() {
  const top = Array.from(layers).at(-1)
  if (top && !background) {
    const root = document.getElementById('root')
    if (root && !root.inert && !root.contains(top)) {
      visibility = root.getAttribute('aria-hidden')
      root.inert = true
      root.setAttribute('aria-hidden', 'true')
      background = root
    }
  } else if (!top && background) {
    if (visibility == null) background.removeAttribute('aria-hidden')
    else background.setAttribute('aria-hidden', visibility)
    background.inert = false
    background = undefined
  }
  for (const layer of layers) {
    layer.inert = layer !== top
    if (layer === top) {
      layer.removeAttribute('aria-hidden')
      layer.setAttribute('aria-modal', 'true')
    } else {
      layer.setAttribute('aria-hidden', 'true')
      layer.removeAttribute('aria-modal')
    }
  }
}

/** Like Sheet, render only for the lifetime of the open dialog. */
export function Dialog(props: React.ComponentProps<typeof Modal>) {
  const root = useRef<Modal>(null)
  useLayoutEffect(() => {
    const node = root.current
    if (!(node instanceof HTMLElement)) return
    layers.add(node)
    // Let the focus trap remember the opener before making it inert. On
    // dismissal, restore it synchronously ahead of the trap's cleanup.
    queueMicrotask(syncLayers)
    return () => {
      layers.delete(node)
      syncLayers()
    }
  }, [])
  return <Modal {...props} ref={root} />
}
