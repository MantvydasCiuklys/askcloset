import AsyncStorage from '@react-native-async-storage/async-storage'
import { randomUUID } from 'expo-crypto'
import { getPendingResultAsync, type ImagePickerResult } from 'expo-image-picker'
import { pickerProof } from './service'
import { isPickerPhoto, releasePhoto } from './photoFiles'
import {
  pickerModes,
  type PhotoPicker,
  type PickerMode,
  type RecoveredSelection,
} from './pickerRecovery'

const key = 'forma-pending-picker-v1'
const lifetime = 5 * 60 * 1000
const canceled = { canceled: true, assets: null } as const
type Marker = { id: string; mode: PickerMode; time: number; proof: string }
const proof = ({ id, mode, time }: Omit<Marker, 'proof'>) =>
  pickerProof(JSON.stringify([id, mode, time]))

function parse(raw: string): Marker | undefined {
  const mark = JSON.parse(raw)
  if (
    typeof mark?.id === 'string' &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(mark.id) &&
    pickerModes.includes(mark.mode) &&
    Number.isSafeInteger(mark.time) &&
    mark.time <= Date.now() &&
    Date.now() - mark.time < lifetime &&
    typeof mark.proof === 'string' &&
    /^[a-f0-9]{64}$/i.test(mark.proof)
  )
    return mark
}

function discard(result: ImagePickerResult | undefined) {
  if (Array.isArray(result?.assets)) {
    for (const asset of result.assets) if (asset?.uri) releasePhoto(asset.uri, 'ImagePicker')
  }
}

async function pending() {
  const result = await getPendingResultAsync()
  if (result) return 'canceled' in result ? result : canceled
}

// Expo has one pending slot, with no request ID. Serialize only access to
// the slot and marker. Waiting for the external picker must not block resume.
let queue = Promise.resolve()
function exclusive<T>(work: () => Promise<T>) {
  const result = queue.then(work)
  queue = result.then(
    () => {},
    () => {},
  )
  return result
}
type Launch = { started: number; marker?: string }
let live: Launch | undefined
let held: RecoveredSelection | undefined

export const photoPicker: PhotoPicker = {
  async launch(mode, open) {
    const flight: Launch = { started: Date.now() }
    const ready = await exclusive(async () => {
      if (live && Date.now() - live.started < lifetime) return false
      held?.discard()
      // Never attribute an older undelivered selection to a new launch.
      try {
        await AsyncStorage.removeItem(key)
        discard(await pending())
        if (mode) {
          const mark = { id: randomUUID(), time: Date.now(), mode }
          const digest = await proof(mark)
          if (digest) {
            const raw = JSON.stringify({ ...mark, proof: digest })
            await AsyncStorage.setItem(key, raw)
            flight.marker = raw
          }
        }
      } catch {
        // Storage or pending-result failures must not disable ordinary picking.
      }
      live = flight
      return true
    })
    if (!ready) return canceled
    let result: ImagePickerResult | undefined
    let claimed = false
    try {
      result = await open()
    } finally {
      await exclusive(async () => {
        if (live !== flight) return
        live = undefined
        claimed = true
        await AsyncStorage.removeItem(key).catch(() => {})
      })
    }
    if (claimed) return result
    discard(result)
    return canceled
  },

  recover() {
    return exclusive(() =>
      recover().catch(async () => {
        await AsyncStorage.removeItem(key).catch(() => {})
        return undefined
      }),
    )
  },
}

async function recover() {
  if (held) {
    const offer = held
    if (!(await offer.current()) || Date.now() >= offer.expires) offer.discard()
    return held
  }
  const raw = await AsyncStorage.getItem(key)
  if (!raw || (live && live.marker !== raw)) return
  const mark = parse(raw)
  if (!mark || (await proof(mark)) !== mark.proof) {
    await AsyncStorage.removeItem(key)
    return
  }
  const result = await pending()
  if (!result) return // An ordinary foreground event may precede the callback.
  live = undefined
  try {
    await AsyncStorage.removeItem(key)
    const { assets } = result
    if (
      !Array.isArray(assets) ||
      !assets.length ||
      (mark.mode !== 'batch' && assets.length !== 1) ||
      !assets.every((asset) => asset?.type === 'image' && isPickerPhoto(asset.uri))
    )
      return
    const expires = mark.time + lifetime
    const current = async () => (await proof(mark).catch(() => undefined)) === mark.proof
    if (Date.now() >= expires || !(await current())) return
    const offer: RecoveredSelection = {
      mode: mark.mode,
      count: assets.length,
      expires,
      current,
      async take(mode) {
        if (held !== offer) return canceled
        held = undefined
        clearTimeout(timer)
        if (mode === mark.mode && Date.now() < expires && (await current())) return result
        discard(result)
        return canceled
      },
      discard() {
        if (held !== offer) return
        held = undefined
        clearTimeout(timer)
        discard(result)
      },
    }
    const timer = setTimeout(offer.discard, expires - Date.now())
    held = offer
    return offer
  } finally {
    if (!held) discard(result)
  }
}
