import { useEffect } from 'react'
import { shareFailed, sharedPhoto } from './sharedPhoto'

type Options = {
  guest: boolean
  check: (photo: File, url?: string) => void
  warn: (message: string) => void
}

// Check a photo that another app shared, once Shopping is on screen.
export function useSharedPhoto({ guest, check, warn }: Options) {
  useEffect(() => {
    if (shareFailed()) warn('Couldn’t open the shared photo. Save it and choose Upload photo.')
    let active = true
    sharedPhoto(guest)
      .then((shared) => {
        if (!shared || !active) return
        if (guest) warn('Sign in to check the photo you shared.')
        else check(shared.file, shared.url)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
}
