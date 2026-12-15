import type { Capture } from './capture'

export type PhotoDropProps = {
  enabled: boolean
  onStart: () => void
  preview: (uri: string) => void
  onPhoto: (photo: Capture) => void
  onError: (message: string) => void
}

// Expo resolves the image drop and paste listener only for the web build.
export function PhotoDrop(_props: PhotoDropProps) {
  return null
}
