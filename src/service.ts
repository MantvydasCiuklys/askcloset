import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Crypto from 'expo-crypto'
import { Alert, Platform } from 'react-native'
import { Data, Piece, Weather, Style, Look, partOf } from './stylist'
import { initializeAccount, type Account } from './account'
import { createWardrobeSync, SaveError } from './wardrobeSync'
export { SaveError } from './wardrobeSync'

const root = process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'web' ? '' : 'http://localhost:3000')
let access: Account | undefined
let starting: Promise<Account> | undefined
let wardrobe: ReturnType<typeof createWardrobeSync>

export function prepareAccount() {
  const nativeNotice =
    Platform.OS === 'web'
      ? undefined
      : () => Alert.alert('Web sign-in only', 'Open AskCloset in a browser to sign in and use photos.')
  return (starting ??= initializeAccount(root, nativeNotice)
    .then(async (account) => {
      access = account
      const prefix =
        account.kind === 'member' ? account.scope + ':' : account.kind === 'demo' ? 'demo:' : ''
      const member = account.kind === 'member'
      // Keep the base revision next to a pending edit. A second device, tab or
      // completed transfer may have changed the remote closet in the meantime.
      let revision: string | null = null
      const pendingEdit = member && (await AsyncStorage.getItem(prefix + 'forma-sync-pending'))
      wardrobe = createWardrobeSync(
        {
          getItem: async (key) => {
            const saved = await AsyncStorage.getItem(prefix + key)
            if (key !== 'forma-state' || !pendingEdit || saved === null) return saved
            const edit = JSON.parse(saved)
            revision = edit.revision
            return edit.snapshot
          },
          setItem: (key, value) =>
            AsyncStorage.setItem(
              prefix + key,
              member && key === 'forma-state' ? JSON.stringify({ revision, snapshot: value }) : value,
            ),
          removeItem: (key) => AsyncStorage.removeItem(prefix + key),
        },
        () => Crypto.randomUUID(),
        async () => {
          if (account.kind === 'demo') return null
          const response = await api('/state')
          const state = await response.json()
          revision = response.headers.get('etag')
          if (member && state !== null && !revision) throw new Error('Missing wardrobe revision.')
          return state
        },
        async (snapshot) => {
          if (account.kind === 'demo') return
          const condition: Record<string, string> = {}
          if (member) {
            if (revision) condition['If-Match'] = revision
            else condition['If-None-Match'] = '*'
          }
          const response = await api('/state', 'PUT', snapshot, condition)
          revision = response.headers.get('etag')
          if (member && !revision) throw new Error('Missing saved wardrobe revision.')
        },
        member,
      )
      return account
    })
    .catch((error) => {
      starting = undefined
      throw error
    }))
}

export const load = () => wardrobe.load()
export const persist = (data: Data) => wardrobe.persist(data)
export const retrySync = (data: Data) => wardrobe.retrySync(data)
export const hasPendingSync = () => wardrobe.hasPendingSync()

export function requirePhotoAccount() {
  if (access?.kind === 'demo') access.signIn()
  return !!access && access.kind !== 'demo'
}

// Only called following a deliberate choice from the migration screen. The
// legacy installation token never accompanies normal account API requests.
export async function transferDevice(device: string) {
  if (access?.kind !== 'member') throw new Error('Sign in before importing.')
  if (await AsyncStorage.getItem(access.scope + ':forma-sync-pending'))
    throw new Error('Continue without transferring to sync the changes on this account first.')
  const [proof, local, marker] = await Promise.all(
    ['forma-device', 'forma-state', 'forma-sync-pending'].map((key) => AsyncStorage.getItem(key)),
  )
  if (!device || proof !== device || (marker !== null && (marker !== proof || local === null)))
    throw new Error('This device’s wardrobe has changed. Reload and try again.')
  const response = await fetch(root + '/api/auth/transfer', {
    method: 'POST',
    redirect: 'error',
    headers: { ...(await access.headers()), 'Content-Type': 'application/json', 'X-Wardrobe': proof },
    body: JSON.stringify({
      consent: true,
      local: local === null ? null : JSON.parse(local),
      pending: !!marker,
    }),
  })
  if (response.status === 409)
    throw new Error(
      'This account already has a wardrobe or this device has already transferred. No data was replaced.',
    )
  if (response.status !== 204) throw new Error('Transfer could not be confirmed. Please retry.')
  if ((await AsyncStorage.getItem('forma-device')) === device) {
    // Retire the credential last so interrupted cleanup can safely retry.
    await AsyncStorage.multiRemove(['forma-state', 'forma-sync-pending'])
    await AsyncStorage.removeItem('forma-device')
  }
}

export async function reloadCloud() {
  if (
    access?.kind !== 'member' ||
    !window.confirm('Discard pending edits on this device and load the saved account wardrobe?')
  )
    return
  await AsyncStorage.multiRemove([access.scope + ':forma-sync-pending', access.scope + ':forma-state'])
  location.reload()
}

export const previousDevice = () => AsyncStorage.getItem('forma-device')
const photoCache = new Map<string, string>()
const pending = new Map<string, Promise<string>>()
export async function api(
  url: string,
  method = 'GET',
  body?: unknown,
  condition: Record<string, string> = {},
): Promise<Response> {
  if (!access || access.kind === 'demo') throw new Error('Sign in to use online features.')
  const headers = access.kind === 'member' ? await access.headers() : { 'X-Wardrobe': wardrobe.device() }
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(),
    url === '/scan' ? 50000 : url === '/analyze' ? 40000 : 14000,
  )
  try {
    const r = await fetch(root + '/api' + url, {
      method,
      redirect: 'error',
      cache: 'no-store',
      headers: { ...condition, ...headers, 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal: controller.signal,
    })
    if (r.status === 412) throw new SaveError('conflict')
    if (!r.ok || r.headers.get('content-type')?.includes('html'))
      throw new Error('Request failed (' + r.status + ')')
    return r
  } finally {
    clearTimeout(timer)
  }
}
export async function weatherAt(city: string): Promise<Weather> {
  const result = await (await api('/weather?city=' + encodeURIComponent(city))).json()
  return { ...result, updated: Date.now() }
}
export function lookup(id: string) {
  return id.startsWith('data:') ? id : photoCache.get(id)
}
export function photoUrl(id: string) {
  if (!pending.has(id))
    pending.set(
      id,
      api('/photos/' + id)
        .then((r) => r.text())
        .then((src) => {
          photoCache.set(id, src)
          return src
        })
        .finally(() => pending.delete(id)),
    )
  return pending.get(id)!
}
export async function upload(image: string): Promise<string> {
  const { id } = await (await api('/photos', 'POST', { image: image.split(',')[1] })).json()
  photoCache.set(id, image)
  return id
}
export async function deletePhoto(id: string) {
  photoCache.delete(id)
  await api('/photos/' + id, 'DELETE')
}
export async function analyze(image: string): Promise<Piece> {
  const tags = await (await api('/analyze', 'POST', { image: image.split(',')[1] })).json()
  return { ...tags, id: Crypto.randomUUID(), photo: 'data:image/png;base64,' + tags.photo }
}

export async function refine(data: Data, style: Style, options: Look[]) {
  const request = {
    occasion: data.occasion,
    style,
    temperature: Math.round(data.weather.temp),
    condition: data.weather.condition,
    outfits: options.map((look) =>
      partOf(data.items, look).map(({ category, color, style, material }) => ({
        category,
        color,
        style,
        material,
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
