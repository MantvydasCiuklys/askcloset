import { sharedProductLink } from './journal'
import type { SharedPhoto } from './sharedPhoto'

const store = 'askcloset-share'
const key = '/shared-photo'
const lifetime = 15 * 60000

// A share that arrived without the worker in place has lost its photo.
let failed = new URLSearchParams(window.location.search).get('share') === 'missed'
export function shareFailed() {
  const once = failed
  failed = false
  return once
}

// Android is the only system that shares files with an installed web app.
export function listenForShares() {
  if (!/Android/i.test(navigator.userAgent) || !navigator.serviceWorker) return
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}

// The photo that public/sw.js set aside. Reading it removes it, unless a guest
// still has to sign in first.
export async function sharedPhoto(keep: boolean): Promise<SharedPhoto | undefined> {
  if (!('caches' in window) || !(await caches.has(store))) return
  const saved = await (await caches.open(store)).match(key)
  const age = Date.now() - Number(saved?.headers.get('x-shared-at'))
  const recent = !!saved && age < lifetime
  if (!recent || !keep) await caches.delete(store)
  if (!recent) return
  const file = new File([await saved.blob()], 'shared', {
    type: saved.headers.get('content-type') ?? '',
  })
  const words = decodeURIComponent(saved.headers.get('x-shared-words') ?? '')
  return { file, url: sharedProductLink(words) }
}
