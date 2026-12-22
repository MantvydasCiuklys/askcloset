import * as Crypto from 'expo-crypto'
import { api, deletePhoto, upload, uploadModel } from './service'
import type { Piece } from './stylist'

export const scanIssues = {
  coverage:
    'Hold the camera level with the piece. Start in front, show both sides and the back, then finish in front.',
  distant: 'The item looks small. Fill more of the frame while keeping the whole piece visible.',
  clipped: 'Part of the piece reaches the edge. Leave space around it for the whole turn.',
  multiple: 'The camera picked up more than one shape. Keep just one unworn piece in view.',
  motion: 'Keep the garment still and move around it at a steady pace. Avoid pauses or cuts.',
  framing: 'Leave a little space around the whole garment, including sleeves and the hem.',
  subject: 'Use one unworn garment against a plain, contrasting background. Keep people out of view.',
  shape: 'The outlines didn’t line up. Keep the camera level and the whole piece in frame.',
  busy: 'Another scan is running. Wait a moment, then try these views again.',
  limit: 'You’ve made a lot of 3D scans in the past hour. Your views stay here. Try again later.',
  network: 'Couldn’t finish the scan. Check your connection and try again.',
}

export type ScanIssue = keyof typeof scanIssues
type Result = {
  reason?: ScanIssue
  model?: string
  piece?: Omit<Piece, 'id' | 'photo'>
  photo?: string
  angles?: number[]
  views?: number
}
export type Scan = {
  piece: Piece
  model?: string
  views: number
  captures?: { uri: string; angle: number }[]
  needsDetails: boolean
}
export type Outcome = { issue: ScanIssue; scan?: never } | { scan: Scan; issue?: never }

export async function reconstruct(
  frames: string[],
  reverse: boolean,
  signal: AbortSignal,
): Promise<Outcome> {
  if (frames.length !== 17 || frames.some((s) => !s.startsWith('data:image/jpeg;base64,')))
    return { issue: 'framing' }
  try {
    const response = await api(
      '/reconstruct',
      'POST',
      {
        frames: frames.map((s) => s.slice(s.indexOf(',') + 1)),
        reverse,
      },
      {},
      signal,
    )
    const result: Result = await response.json()
    if (!result.photo || !result.photo.startsWith('iVBOR')) return { issue: result.reason ?? 'shape' }
    const piece: Piece = {
      id: Crypto.randomUUID(),
      name: '',
      category: 'Tops',
      color: '',
      material: '',
      style: 'Any style',
      ...result.piece,
      photo: 'data:image/png;base64,' + result.photo,
    }
    // The last frame closes the orbit. Keep the other views only while the
    // review is open, outside the piece, wishlist, model and saved photo.
    const captures = result.model
      ? frames.slice(0, -1).map((uri, i) => ({
          uri,
          angle: result.angles?.[i] ?? ((reverse ? -1 : 1) * i * Math.PI) / 8,
        }))
      : undefined
    return {
      scan: {
        piece,
        captures,
        model: result.model,
        views: result.views ?? 0,
        needsDetails: !piece.name.trim(),
      },
    }
  } catch (e) {
    if (signal.aborted) throw e
    const code = e instanceof Error ? e.message : ''
    if (code.includes('(limit)')) return { issue: 'limit' }
    return { issue: code.includes('(429)') ? 'busy' : code.includes('(422)') ? 'framing' : 'network' }
  }
}

export function modelBytes(encoded: string) {
  const decoded = atob(encoded)
  const bytes = new Uint8Array(decoded.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i)
  return bytes
}

// The browser keeps the preview in memory until the user explicitly saves.
// Never embed the many-megabyte model or any source frames in wardrobe JSON.
export async function saveScan(piece: Piece, model?: string) {
  const created: string[] = []
  try {
    let modelId = piece.modelId
    if (model) {
      modelId = await uploadModel(model)
      created.push(modelId)
    }
    let photo = piece.photo
    if (photo?.startsWith('data:')) {
      photo = await upload(photo)
      created.push(photo)
    }
    // Guest descriptions are plain catalog choices. Keep absent media fields
    // absent so signing in can offer to resume the check without any private data.
    return { ...piece, ...(photo && { photo }), ...(modelId && { modelId }) }
  } catch (error) {
    await Promise.allSettled(created.map((id) => deletePhoto(id)))
    throw error
  }
}

export async function loadModel(id: string | undefined, signal: AbortSignal) {
  const response = id
    ? await api('/models/' + encodeURIComponent(id), 'GET', undefined, {}, signal)
    : await fetch('/models/cardigan.glb', { redirect: 'error', signal })
  if (!response.ok || response.headers.get('content-type')?.includes('html'))
    throw new Error('Missing model')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length < 128 || bytes[0] !== 103 || bytes[1] !== 108 || bytes[2] !== 84 || bytes[3] !== 70)
    throw new Error('Invalid model')
  return bytes
}

export function downloadModel(bytes: Uint8Array, label: string) {
  downloadFile(new Blob([new Uint8Array(bytes)], { type: 'model/gltf-binary' }), label, 'glb')
}

export function downloadFile(
  file: Blob,
  label: string,
  extension: 'glb' | 'mp4' | 'webm' | 'png' | 'csv',
) {
  // Scope the URL to this deliberate local download. Storage ids never form public URLs.
  const link = document.createElement('a')
  const object = URL.createObjectURL(file)
  link.href = object
  link.download =
    (label
      .replace(/[^\p{L}\p{N} _-]/gu, '')
      .trim()
      .slice(0, 80) || 'AskCloset') +
    '.' +
    extension
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(object), 30000)
  }
}
