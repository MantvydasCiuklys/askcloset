import type { Size } from './cropGeometry'

export type PhotoEdit = {
  crop?: Size & { originX: number; originY: number }
  turns?: number
  limit?: number
  jpeg?: boolean
}

export type EncodedPhoto = Size & { uri: string }

export function photoDimensions({ width, height }: Size, limit?: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw new Error('Unreadable image')
  const ratio = limit ? Math.min(1, limit / Math.max(width, height)) : 1
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  }
}
