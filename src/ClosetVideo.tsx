import type { BatchPhoto } from './capture'
import { Action } from './ui'

export type ClosetVideoProps = {
  back: () => void
  scan3d?: () => void
  review: (photos: BatchPhoto[]) => void
}

// The native builds don't expose the browser video decoder.
export function ClosetVideo({ back }: ClosetVideoProps) {
  return <Action label="Back to photos" on={back} />
}
