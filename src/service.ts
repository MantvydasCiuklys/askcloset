import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Crypto from 'expo-crypto'
import { Alert, AppState, Platform } from 'react-native'
import { Data, Piece, Weather, Style, Look, partOf } from './stylist'
import { initializeAccount, type Account } from './account'
import { createWardrobeSync, SaveError } from './wardrobeSync'
import { createPhotoCache } from './photoCache'
import { photoHeaders, photoPath, readPhoto } from './photoResponse'
import { decodeGuestCatalog } from './guestChoices'
import { createRevisions } from './revisions'
import { restoreWardrobe } from './wardrobeState'
import { MEDIA_REMOVALS, mediaId, removalIds } from './mediaCleanup'
import { UPLOAD_PREFIX, uploadReceipts } from './uploadCleanup'
import { requestWithDeadline } from './requestDeadline'
import { overLimit, sendPatiently } from './rateLimit'
import type { Bounds } from './cropGeometry'
export { SaveError } from './wardrobeSync'
export type { TabField, TabReview } from './tabReview'

const root = process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'web' ? '' : 'http://localhost:3000')
// The account wardrobe that a pending edit started from.
const COMMON = 'forma-sync-base'
let access: Account | undefined
let starting: Promise<Account> | undefined
let wardrobe: ReturnType<typeof createWardrobeSync>
// Set once the shopper confirms deletion. A late save must not recreate the closet.
let erasing = false

// A guest with in-progress checks may want to continue them after sign-in.
// Share one prompt for the camera, library, profile and drag-and-drop flows.
let reviewChecks: ((proceed: () => void) => void) | undefined
export function beforeGuestSignIn(show: NonNullable<typeof reviewChecks>) {
  reviewChecks = show
  return () => {
    if (reviewChecks === show) reviewChecks = undefined
  }
}

export function prepareAccount() {
  const nativeNotice =
    Platform.OS === 'web'
      ? undefined
      : () => Alert.alert('Web sign-in only', 'Open AskCloset in a browser to sign in and use photos.')
  return (starting ??= initializeAccount(root, nativeNotice)
    .then(async (initial) => {
      const account =
        Platform.OS === 'web' && initial.kind === 'demo'
          ? {
              ...initial,
              signIn: () => (reviewChecks ? reviewChecks(initial.signIn) : initial.signIn()),
            }
          : initial
      access = account
      const prefix =
        account.kind === 'member' ? account.scope + ':' : account.kind === 'demo' ? 'demo:' : ''
      const member = account.kind === 'member'
      // Keep the base revision next to a pending edit. A second device, tab or
      // completed transfer may have changed the remote closet in the meantime.
      const revisions = createRevisions(() => Crypto.randomUUID())
      let commonStored: string | null = null
      wardrobe = createWardrobeSync(
        {
          getItem: async (key, compareOnly) => {
            const saved = await AsyncStorage.getItem(prefix + key)
            if (
              !member ||
              key !== 'forma-state' ||
              saved === null ||
              (!compareOnly && !(await AsyncStorage.getItem(prefix + 'forma-sync-pending')))
            )
              return saved
            const snapshot = revisions.unpack(saved, !compareOnly)
            if (!compareOnly) revisions.unpackCopy(await AsyncStorage.getItem(prefix + COMMON))
            return snapshot
          },
          setItem: async (key, value) => {
            if (!member || key !== 'forma-state') return AsyncStorage.setItem(prefix + key, value)
            const edit = revisions.pack(value)
            try {
              await AsyncStorage.setItem(prefix + key, edit)
            } catch {
              // The edit matters more than the copy that helps to combine it.
              await AsyncStorage.removeItem(prefix + COMMON)
              return AsyncStorage.setItem(prefix + key, edit)
            }
            const copy = revisions.packCopy()
            if (!copy || commonStored === revisions.base()) return
            await AsyncStorage.setItem(prefix + COMMON, copy).then(
              () => (commonStored = revisions.base()),
              () => {},
            )
          },
          removeItem: async (key) => {
            await AsyncStorage.removeItem(prefix + key)
            if (!member || key !== 'forma-state') return
            commonStored = null
            await AsyncStorage.removeItem(prefix + COMMON)
          },
        },
        () => Crypto.randomUUID(),
        async () => {
          if (account.kind === 'demo') return null
          const response = await api('/state')
          const state = await response.json()
          revisions.adopt(response.headers.get('etag'), JSON.stringify(state))
          if (member && state !== null && !revisions.base())
            throw new Error('Missing wardrobe revision.')
          return state
        },
        async (snapshot) => {
          if (account.kind === 'demo') return
          if (!member) return void (await api('/state', 'PUT', snapshot))
          const save = revisions.request()
          const response = await api('/state', 'PUT', snapshot, save.headers)
          const acknowledged = response.headers.get('etag')
          if (!acknowledged) throw new Error('Missing saved wardrobe revision.')
          save.saved(acknowledged, snapshot)
        },
        member,
        {
          guest: account.kind === 'demo',
          deleteFile: removeFile,
          getAllKeys: async () =>
            (await AsyncStorage.getAllKeys())
              .filter((key) => key.startsWith(prefix + UPLOAD_PREFIX))
              .map((key) => key.slice(prefix.length)),
          locks: Platform.OS === 'web' ? (navigator.locks ?? null) : undefined,
          localTabs: Platform.OS === 'web' && !member,
          common: revisions.copy,
          peek: async () => {
            const response = await api('/state')
            const state = await response.json()
            const revision = response.headers.get('etag')
            return {
              state,
              changed: revision !== revisions.base(),
              adopt: () => revisions.adopt(revision, JSON.stringify(state)),
            }
          },
        },
      )
      // Failed imports never change wardrobe state, so there may be no normal
      // sync notification to trigger a retry when connectivity returns.
      if (account.kind !== 'demo') {
        const reconnect = () => void wardrobe.retryUploads().catch(() => {})
        if (Platform.OS === 'web') window.addEventListener('online', reconnect)
        else
          AppState.addEventListener('change', (state) => {
            if (state === 'active') reconnect()
          })
      }
      return account
    })
    .catch((error) => {
      starting = undefined
      throw error
    }))
}

export const load = () => wardrobe.load()
export const persist = (data: Data, removedPhotos?: string[]) =>
  erasing ? Promise.resolve() : wardrobe.persist(data, removedPhotos)
export const retrySync = (data: Data) => wardrobe.retrySync(data)
export const hasPendingSync = () => wardrobe.hasPendingSync()
export const hasVolatileEdits = () => wardrobe?.hasVolatileEdits() ?? false
export const reviewTabChanges = () => wardrobe.reviewTabChanges()
export const resolveTabChanges = (...args: Parameters<typeof wardrobe.resolveTabChanges>) =>
  wardrobe.resolveTabChanges(...args)

export function requirePhotoAccount() {
  if (access?.kind === 'demo') access.signIn()
  return !!access && access.kind !== 'demo'
}

// Bind a short-lived Android picker marker to this installation and API.
// No separate copy of the device credential or server URL goes into storage.
export async function pickerProof(marker: string) {
  if (Platform.OS !== 'android' || access?.kind !== 'legacy') return
  const device = wardrobe?.device()
  if (!device || (await previousDevice()) !== device) return
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify(['askcloset-picker-v1', root, marker, device]),
  )
}

// Only called following a deliberate choice from the migration screen. The
// legacy installation token never accompanies normal account API requests.
export async function transferDevice(device: string) {
  if (access?.kind !== 'member') throw new Error('Sign in before importing.')
  const member = access
  if (await AsyncStorage.getItem(access.scope + ':forma-sync-pending'))
    throw new Error('Continue without transferring to sync the changes on this account first.')
  const [proof, local, marker] = await Promise.all(
    ['forma-device', 'forma-state', 'forma-sync-pending'].map((key) => AsyncStorage.getItem(key)),
  )
  if (!device || proof !== device || (marker !== null && (marker !== proof || local === null)))
    throw new Error('This device’s wardrobe has changed. Reload and try again.')
  const response = await requestWithDeadline(async (signal) => {
    const headers = await member.headers()
    if (signal.aborted || member !== access) throw new Error('Transfer cancelled.')
    return fetch(root + '/api/auth/transfer', {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { ...headers, 'Content-Type': 'application/json', 'X-Wardrobe': proof },
      body: JSON.stringify({
        consent: true,
        local: local === null ? null : restoreWardrobe(JSON.parse(local)),
        pending: !!marker,
      }),
    })
  }, 40000).catch((error) => {
    if (error instanceof Error && error.name === 'AbortError')
      throw new Error(
        'The transfer took too long to confirm. Your device copy is still here. Try again.',
      )
    throw error
  })
  if (response.status === 409)
    throw new Error(
      'This account already has a wardrobe or this device has already transferred. No data was replaced.',
    )
  if (response.status !== 204) throw new Error('Transfer could not be confirmed. Please retry.')
  if (member === access && (await AsyncStorage.getItem('forma-device')) === device) {
    // The server moves every media row, including failed rollbacks. Rebind
    // their receipts only after the authenticated transfer is acknowledged.
    const uploads = await uploadReceipts(AsyncStorage, device)
    const removed = removalIds(await AsyncStorage.getItem(MEDIA_REMOVALS), device)
    if (uploads.size || removed.length) {
      const prefix = member.scope + ':'
      const target = (await AsyncStorage.getItem(prefix + 'forma-device')) ?? Crypto.randomUUID()
      await AsyncStorage.setItem(prefix + 'forma-device', target)
      const receipts = new Map(uploads)
      for (const id of removed) receipts.set(id, true)
      for (const [id, discarded] of receipts)
        await AsyncStorage.setItem(prefix + UPLOAD_PREFIX + id, (discarded ? 'discard:' : '') + target)
    }
    // Retire the credential last so interrupted cleanup can safely retry.
    await AsyncStorage.multiRemove([
      'forma-state',
      'forma-sync-pending',
      MEDIA_REMOVALS,
      ...Array.from(uploads.keys(), (id) => UPLOAD_PREFIX + id),
    ])
    await AsyncStorage.removeItem('forma-device')
  }
}

// Brings in changes that another device made to this account.
export async function catchUp(apply: (data: Data, combined: boolean) => void) {
  return access?.kind === 'member' && !erasing ? wardrobe.catchUp(apply) : false
}

export async function reloadCloud() {
  if (access?.kind !== 'member') return
  await wardrobe.discardPending()
  location.reload()
}

// Deletes the wardrobe, photos and models of this account from the server, then
// the copy on this device. The caller ends the session afterwards.
export async function eraseAccount() {
  if (access?.kind !== 'member') throw new Error('Sign in before deleting your account.')
  const { scope } = access
  // Stays set after a failure. Part of the closet may be gone, so only a reload
  // can tell what is left.
  erasing = true
  await api('/account', 'DELETE')
  try {
    const keys = await AsyncStorage.getAllKeys()
    await AsyncStorage.multiRemove(keys.filter((key) => key.startsWith(scope + ':')))
  } catch {
    // The account is already gone. Blocked storage must not suggest otherwise.
  }
}

export const previousDevice = () => AsyncStorage.getItem('forma-device')
export const guestStateKey = 'demo:forma-state'

// Only the signed-in web app can offer references to the public catalog.
// Neither the guest snapshot nor any browser identifier leaves this function.
export async function readGuestCatalog() {
  const member = access
  if (Platform.OS !== 'web' || member?.kind !== 'member') return
  try {
    const snapshot = await AsyncStorage.getItem(guestStateKey)
    if (member === access) return decodeGuestCatalog(snapshot)
  } catch {
    // Guest storage is optional and must never block the account profile.
  }
}

export class StorageFullError extends Error {
  constructor() {
    super('Your photo storage is full. Remove pieces you no longer need, then try again.')
  }
}
// Retrying cannot help when the account is full, so say so instead.
export const saveProblem = (error: unknown, fallback: string) =>
  error instanceof StorageFullError ? error.message : fallback

export async function api(
  url: string,
  method = 'GET',
  body?: unknown,
  condition: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<Response> {
  if (!access || access.kind === 'demo') throw new Error('Sign in to use online features.')
  if (erasing && url !== '/account') throw new Error('This account is being deleted.')
  const account = access
  const timeout =
    url === '/reconstruct'
      ? 110000
      : url === '/scan'
        ? 50000
        : url === '/analyze' ||
            url.startsWith('/models') ||
            (url === '/photos' && method === 'POST') ||
            url === '/account'
          ? 40000
          : 14000
  return requestWithDeadline(
    async (active) => {
      const r = await sendPatiently(async () => {
        const headers =
          account.kind === 'member' ? await account.headers() : { 'X-Wardrobe': wardrobe.device() }
        if (active.aborted || account !== access) throw new Error('Request cancelled.')
        return fetch(root + '/api' + url, {
          method,
          redirect: 'error',
          cache: 'no-store',
          headers: { ...condition, ...headers, 'Content-Type': 'application/json' },
          body: typeof body === 'string' ? body : JSON.stringify(body),
          signal: active,
        })
      }, active)
      if (r.status === 412) throw new SaveError('conflict')
      if (r.status === 507) throw new StorageFullError()
      if (overLimit(r)) throw new Error('Request failed (limit)')
      // Another session retained the file. The server protected it and this
      // stale removal should not retry once the new reference disappears.
      if (r.status === 409 && method === 'DELETE' && url.startsWith('/photos/')) return r
      if (!r.ok || r.headers.get('content-type')?.includes('html'))
        throw new Error('Request failed (' + r.status + ')')
      return r
    },
    timeout,
    signal,
  )
}
export async function weatherAt(city: string): Promise<Weather> {
  const result = await (await api('/weather?city=' + encodeURIComponent(city))).json()
  return { ...result, updated: Date.now() }
}
export async function forecastAt(city: string): Promise<Record<string, Weather>> {
  return (await api('/forecast?city=' + encodeURIComponent(city.trim()))).json()
}
const photos = createPhotoCache(async (id, signal, size) => {
  const response = await api(photoPath(id, size), 'GET', undefined, photoHeaders(size), signal)
  return readPhoto(response, signal, size)
})
// Native image decoders don't uniformly support transparent WebP. Normalize
// before the cache, so a native grid and its detail view share one original.
const photoSize = (size?: 'thumb') => (Platform.OS === 'web' ? size : undefined)
export const lookup = (id: string, size?: 'thumb') => photos.lookup(id, photoSize(size))
export const requestPhoto = (id: string, size?: 'thumb') => photos.request(id, photoSize(size))
export function discardInvalidPhoto(id: string, src: string, size?: 'thumb') {
  photos.discard(id, src, photoSize(size))
}
export function photoUrl(id: string) {
  return photos.request(id).promise
}
async function uploadMedia(path: '/photos' | '/models', body: { image: string } | { model: string }) {
  const created = wardrobe.createdUpload
  if (!created) throw new Error('Upload unavailable.')
  const { id } = await (await api(path, 'POST', body)).json()
  if (!mediaId(id)) throw new Error('Invalid upload.')
  await created(id)
  return id
}
export const uploadModel = (model: string) => uploadMedia('/models', { model })
export async function upload(image: string): Promise<string> {
  const id = await uploadMedia('/photos', { image: image.split(',')[1] })
  photos.put(id, image)
  return id
}
export async function deletePhoto(id: string) {
  photos.forget(id)
  await wardrobe.abandonUpload(id)
}
async function removeFile(id: string) {
  photos.forget(id)
  await api(photoPath(id), 'DELETE')
}
export type Recognition = Omit<Piece, 'id'> & {
  isolation?: Bounds
  suggestions?: string[]
  upright?: 1 | 2 | 3
  photo: string
}

export function recognizedPhoto(tags: Recognition) {
  // Placement and suggested edits are local to review, never saved on a garment.
  const { isolation, suggestions, upright, ...details } = tags
  const cutout = 'data:image/png;base64,' + tags.photo
  return {
    piece: { ...details, id: Crypto.randomUUID(), photo: cutout },
    isolation,
    suggestions,
    upright: upright === 1 || upright === 2 || upright === 3 ? upright : undefined,
    cutout,
  }
}
export async function analyzePhoto(image: string, signal?: AbortSignal) {
  const response = await api('/analyze', 'POST', { image: image.split(',')[1] }, {}, signal)
  return recognizedPhoto(await response.json())
}
export async function analyze(image: string, signal?: AbortSignal): Promise<Piece> {
  return (await analyzePhoto(image, signal)).piece
}

export async function refine(data: Data, style: Style, options: Look[]) {
  const request = {
    occasion: data.occasion,
    style,
    temperature: Math.round(data.weather.temp),
    condition: data.weather.condition,
    outfits: options.map((look) =>
      partOf(data.items, look).map(({ category, color, style, material, materialEstimated }) => ({
        category,
        color,
        style,
        material: materialEstimated ? '' : material,
      })),
    ),
  }
  const r = await api('/stylist', 'POST', request)
  if (r.status === 204) return options
  const { index, title, tip } = await r.json()
  if (!options[index] || !title || !tip) return options
  const best = { ...options[index], title, story: tip }
  return [best, ...options.filter((_, i) => i !== index)]
}
