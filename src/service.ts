import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Crypto from 'expo-crypto'
import { Platform } from 'react-native'
import { Data, Piece, Weather, Style, Look, partOf } from './stylist'
import { createWardrobeSync } from './wardrobeSync'
export { SaveError } from './wardrobeSync'

const root = process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'web' ? '' : 'http://localhost:3000')
const wardrobe = createWardrobeSync(
  AsyncStorage,
  () => Crypto.randomUUID(),
  async () => (await api('/state')).json(),
  async (snapshot) => {
    await api('/state', 'PUT', snapshot)
  },
)
export const { load, persist, retrySync, hasPendingSync } = wardrobe
const photoCache = new Map<string, string>()
const pending = new Map<string, Promise<string>>()
export async function api(url: string, method = 'GET', body?: unknown): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(),
    url === '/scan' ? 50000 : url === '/analyze' ? 40000 : 14000,
  )
  try {
    const r = await fetch(root + '/api' + url, {
      method,
      headers: { 'X-Wardrobe': wardrobe.device(), 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal: controller.signal,
    })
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
