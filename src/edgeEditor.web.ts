import type { Capture } from './capture'
import type { EdgeEditor } from './edgeEditor'

async function decode(uri: string) {
  if (!/^data:image\/(png|jpeg|webp);base64,/i.test(uri)) throw new Error('Missing local image')
  const image = new Image()
  image.src = uri
  await image.decode()
  return image
}
function canvas(width: number, height: number) {
  const layer = document.createElement('canvas')
  layer.width = width
  layer.height = height
  const ctx = layer.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.imageSmoothingQuality = 'high'
  return ctx
}

export async function prepareEdges(source: Capture): Promise<EdgeEditor> {
  const { cutout, isolation } = source
  if (!cutout) throw new Error('Missing cutout')
  // Never even decode the original of a photo containing a person or a
  // cutout-only result. Restore can still undo local eraser strokes.
  if (source.cutoutOnly || !isolation) return { cutout }
  const { left, top, right, bottom } = isolation
  if (!(0 <= left && left < right && right <= 1 && 0 <= top && top < bottom && bottom <= 1))
    return { cutout }
  const [mask, full] = await Promise.all([decode(cutout), decode(source.crop?.image ?? source.original)])
  const { naturalWidth: w, naturalHeight: h } = mask
  const { naturalWidth: W, naturalHeight: H } = full
  // Include a little extra space to recover missing cuffs and straps beyond
  // the model's tight crop. Give both layers exactly the same pixel transform.
  const dx = (right - left) / w,
    dy = (bottom - top) / h
  const margin = Math.round(0.1 * Math.max(w, h))
  const l = Math.min(margin, Math.floor(left / dx))
  const r = Math.min(margin, Math.floor((1 - right) / dx))
  const t = Math.min(margin, Math.floor(top / dy))
  const b = Math.min(margin, Math.floor((1 - bottom) / dy))
  const paddedW = w + l + r,
    paddedH = h + t + b
  const scale = Math.min(1, 850 / Math.max(paddedW, paddedH))
  const width = Math.round(paddedW * scale),
    height = Math.round(paddedH * scale)
  const area = {
    left: Math.max(0, left - l * dx),
    top: Math.max(0, top - t * dy),
    right: Math.min(1, right + r * dx),
    bottom: Math.min(1, bottom + b * dy),
  }
  const ctx = canvas(width, height)
  ctx.drawImage(
    full,
    area.left * W,
    area.top * H,
    (area.right - area.left) * W,
    (area.bottom - area.top) * H,
    0,
    0,
    width,
    height,
  )
  const restore = ctx.canvas.toDataURL()
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(
    mask,
    (l * width) / paddedW,
    (t * height) / paddedH,
    (w * width) / paddedW,
    (h * height) / paddedH,
  )
  return { cutout: ctx.canvas.toDataURL(), restore, isolation: area }
}

// Keep only the edited foreground, even when the next recognition fails.
// Recompute the alignment so a second edit starts on the corrected edges.
export async function trimEdges(editor: EdgeEditor, png: string): Promise<EdgeEditor> {
  const mask = await decode(png)
  const { naturalWidth: w, naturalHeight: h } = mask
  const ctx = canvas(w, h)
  ctx.drawImage(mask, 0, 0)
  const rgba = ctx.getImageData(0, 0, w, h).data
  let x0 = w,
    y0 = h,
    x1 = 0,
    y1 = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] < 12) continue
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x + 1)
      y1 = Math.max(y1, y + 1)
    }
  }
  if (x0 >= x1 || y0 >= y1) throw new Error('Empty cutout')
  const out = canvas(x1 - x0, y1 - y0)
  out.drawImage(mask, -x0, -y0)
  const area = editor.isolation
  return {
    cutout: out.canvas.toDataURL(),
    isolation: area && {
      left: area.left + (x0 * (area.right - area.left)) / w,
      top: area.top + (y0 * (area.bottom - area.top)) / h,
      right: Math.min(1, area.left + (x1 * (area.right - area.left)) / w),
      bottom: Math.min(1, area.top + (y1 * (area.bottom - area.top)) / h),
    },
  }
}
