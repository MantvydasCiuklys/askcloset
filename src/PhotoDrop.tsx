export type PhotoDropProps = {
  enabled: boolean
  onFile: (file: File) => void
  onError: (message: string) => void
}

// Expo resolves the image drop and paste listener only for the web build.
export function PhotoDrop(_props: PhotoDropProps) {
  return null
}
