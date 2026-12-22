import React, { useEffect, useRef } from 'react'
import { Asset } from 'expo-asset'
import { font, accent, ink, orchid } from './ui'
import logo from '../assets/brand/logo.json'
import { assets } from './garmentAssets'
import { tintFor } from './basicColors'
import { requestPhoto, discardInvalidPhoto } from './service'
import { downloadFile } from './scanService'
import type { Piece } from './stylist'
import type { CardScene, CardSurfaceProps, CardActions } from './cardScene'

const pixels = 3
// Browsers may move a canvas off the graphics card once its pixels are read, and
// the two scale photos slightly differently. Draw every export the same way.
const software: CanvasRenderingContext2DSettings = { willReadFrequently: true }

function imageFile(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (file) => (file ? resolve(file) : reject(new Error('Could not create a PNG'))),
      'image/png',
    )
  })
}

function actions(file: Blob): CardActions {
  const name = 'AskCloset-outfit'
  const download = async () => downloadFile(file, name, 'png')
  try {
    if (navigator.canShare && navigator.share) {
      const photo = new File([file], name + '.png', { type: 'image/png', lastModified: 0 })
      if (navigator.canShare({ files: [photo] }))
        return { download, share: () => navigator.share({ files: [photo] }) }
    }
  } catch {
    // File sharing can be disabled by the browser, including in a web view.
  }
  return { download }
}

// The built-in illustrations use an sRGB matrix in the product UI. Apply the
// same matrix once at source resolution so recolored basics keep their folds.
function recolor(image: HTMLImageElement, matrix: number[]) {
  const layer = document.createElement('canvas')
  layer.width = image.naturalWidth
  layer.height = image.naturalHeight
  const ctx = layer.getContext('2d', software)
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.drawImage(image, 0, 0)
  const buffer = ctx.getImageData(0, 0, layer.width, layer.height)
  const data = buffer.data
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    const total = data[i] + data[i + 1] + data[i + 2]
    data[i] = matrix[0] * total + matrix[4] * 255
    data[i + 1] = matrix[5] * total + matrix[9] * 255
    data[i + 2] = matrix[10] * total + matrix[14] * 255
  }
  ctx.putImageData(buffer, 0, 0)
  return layer
}

async function decode(piece: Piece, release: (cancel: () => void) => void) {
  const image = new Image()
  const id = piece.photo
  let uri: string
  if (id) {
    const request = requestPhoto(id)
    release(request.release)
    uri = await request.promise
    if (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(uri)) throw new Error('Photo unavailable')
  } else {
    const source = assets[piece.template ?? piece.id]
    if (!source) throw new Error('Missing illustration')
    uri = Asset.fromModule(source).uri
  }
  image.src = uri
  try {
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Photo unavailable')
  } catch (error) {
    if (id) discardInvalidPhoto(id, uri)
    throw error
  }
  const tint = !id && piece.template && tintFor(piece.template, piece.color)
  return tint ? recolor(image, tint) : image
}

function brand(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = accent
  ctx.lineWidth = 7.3
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(logo.hanger))
  ctx.fillStyle = orchid
  ctx.fill(new Path2D(logo.shine))
  ctx.fillStyle = ink
  ctx.fill(new Path2D(logo.lettering))
}

type Photo = HTMLImageElement | HTMLCanvasElement
function paint(canvas: HTMLCanvasElement, scene: CardScene, images: Map<Piece, Photo>) {
  const ctx = canvas.getContext('2d', { alpha: false, ...software })
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.setTransform(pixels, 0, 0, pixels, 0, 0)
  ctx.fillStyle = scene.background
  ctx.fillRect(0, 0, scene.width, scene.height)
  ctx.imageSmoothingQuality = 'high'
  for (const node of scene.nodes) {
    ctx.save()
    ctx.translate(node.x, node.y)
    if (node.kind === 'brand') {
      ctx.scale(node.width / logo.width, node.width / logo.width)
      brand(ctx)
    } else if (node.kind === 'tile') {
      ctx.fillStyle = node.fill
      ctx.beginPath()
      if (ctx.roundRect) ctx.roundRect(0, 0, node.width, node.height, node.radius)
      else ctx.rect(0, 0, node.width, node.height)
      ctx.fill()
    } else if (node.kind === 'text') {
      ctx.font = node.size + 'px ' + font[node.font]
      ctx.fillStyle = node.color
      ctx.textBaseline = 'middle'
      ctx.textAlign = node.align ?? 'left'
      if (node.spacing) ctx.letterSpacing = node.spacing + 'px'
      const left = node.align === 'right' ? node.width : node.align === 'center' ? node.width / 2 : 0
      ctx.fillText(node.text, left, node.height / 2 + node.size * 0.04, node.width)
    } else {
      const image = images.get(node.piece)
      if (!image) throw new Error('Missing piece')
      const ratio = Math.min(node.width / image.width, node.height / image.height)
      const width = image.width * ratio,
        height = image.height * ratio
      ctx.translate(node.width / 2, node.height / 2)
      ctx.rotate((node.angle * Math.PI) / 180)
      if (node.shadow) {
        ctx.shadowColor = 'rgba(40,22,18,0.20)'
        ctx.shadowOffsetX = pixels * 0.9
        ctx.shadowOffsetY = pixels * 3.7
        ctx.shadowBlur = pixels * 5.5
      }
      ctx.drawImage(image, -width / 2, -height / 2, width, height)
    }
    ctx.restore()
  }
}

// Render only the supplied card, never a screen grab or the source photo.
// Share and download use the same encoded bytes as the visible preview.
export function CardSurface({ scene, width, ready, fail }: CardSurfaceProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let active = true
    const releases = new Set<() => void>()
    function release() {
      releases.forEach((fn) => fn())
      releases.clear()
    }
    async function render(target: HTMLCanvasElement) {
      const pieces = new Set(scene.nodes.flatMap((n) => (n.kind === 'image' ? [n.piece] : [])))
      const images = new Map<Piece, Photo>()
      await Promise.all([
        document.fonts.ready,
        ...Array.from(pieces, async (piece) => {
          const image = await decode(piece, (fn) => releases.add(fn))
          if (active) images.set(piece, image)
        }),
      ])
      if (!active) return
      paint(target, scene, images)
      images.clear()
      const file = await imageFile(target)
      if (active) ready(actions(file))
    }
    void render(canvas)
      .catch(() => {
        if (active) fail()
      })
      .finally(release)
    return () => {
      active = false
      release()
    }
  }, [scene, ready, fail])
  return (
    <canvas
      aria-label="Outfit image preview"
      role="img"
      ref={ref}
      width={scene.width * pixels}
      height={scene.height * pixels}
      style={{
        width,
        height: (width * scene.height) / scene.width,
        display: 'block',
        background: scene.background,
      }}
    />
  )
}
