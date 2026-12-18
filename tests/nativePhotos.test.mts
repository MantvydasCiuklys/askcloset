import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { registerHooks } from 'node:module'
import { before, beforeEach, test } from 'node:test'
import { releasePhoto as releaseBrowserPhoto } from '../src/photoFiles.web.ts'
import { photoPicker as standardPicker } from '../src/photoPicker.ts'
import {
  hasPickerSheets,
  trackPickerSheet,
  whenSheetsClose,
  type PickerMode,
  type PhotoPicker,
} from '../src/pickerRecovery.ts'

// Run the real capture and scan paths with in-memory Expo and service adapters.
let capture: typeof import('../src/capture.ts')
let scan: typeof import('../src/scan.ts')
let files: typeof import('../src/photoFiles.ts')
let picker: PhotoPicker
before(async () => {
  const adapters = [
    'react-native',
    'expo-crypto',
    'expo-image-picker',
    'expo-image-manipulator',
    'expo-file-system',
    '@react-native-async-storage/async-storage',
    './service',
    './stillCamera',
  ]
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (adapters.includes(name)) return { url: import.meta.url, shortCircuit: true }
      if (name === './photoPicker') return next('./photoPicker.android.ts', context)
      return next(name.startsWith('./') ? name + '.ts' : name, context)
    },
  })
  try {
    capture = await import('../src/capture.ts')
    scan = await import('../src/scan.ts')
    files = await import('../src/photoFiles.ts')
    picker = (await import('../src/photoPicker.android.ts')).photoPicker
  } finally {
    hooks.deregister()
  }
})

const cache = 'file:///data/user/0/app/cache/'
const photo = 'ABCDEF01-2934-4567-89AB-ABCDEF012345.HEIC'
const input = cache + 'ImagePicker/' + photo
const output = cache + 'ImageManipulator/01234567-89ab-4cde-b012-3456789abcde.jpg'
const asset = { type: 'image' as const, uri: input, width: 0, height: 0 }
const other = { ...asset, uri: input.replace('ABCDEF01', 'ABCDEF02') }
let assets = [asset]
let encoded: string[] = []
const removed: string[] = []
const widths: number[] = []
let references = 0
let owner = 'device-1'
let pending: unknown
let launches = 0
const requests: string[] = []
const disk = new Map<string, string>()

beforeEach(() => {
  assets = [asset]
  encoded = ['photo']
  removed.length = widths.length = references = 0
  requests.length = launches = 0
  owner = 'device-1'
  pending = null
  disk.clear()
})

export default {
  async getItem(key: string) {
    return disk.get(key) ?? null
  },
  async setItem(key: string, value: string) {
    disk.set(key, value)
  },
  async removeItem(key: string) {
    disk.delete(key)
  },
}
export const pickerProof = async (mark: string) =>
  owner
    ? createHash('sha256')
        .update(mark + owner)
        .digest('hex')
    : undefined
export const getPendingResultAsync = async () => {
  const prior = pending
  pending = null
  return prior
}

export const Platform = { OS: 'android' }
export const requirePhotoAccount = () => true
export const requestCameraPermissionsAsync = async () => ({ granted: true })
export const launchImageLibraryAsync = async () => {
  launches++
  return { canceled: false as const, assets }
}
export const takeStillPhoto = launchImageLibraryAsync
export const api = async (path: string, _method: string, body: { mode: string }) => {
  requests.push(path + '/' + body.mode)
  return { json: async () => [] }
}
export const randomUUID = () => '01234567-89ab-4cde-b012-3456789abcde'
export const analyzePhoto = async () => {
  throw new Error('offline')
}
export const recognizedPhoto = () => undefined
export const Paths = { cache: { uri: cache } }
export class File {
  uri: string
  exists = true
  constructor(uri: string) {
    this.uri = uri
  }
  delete() {
    removed.push(this.uri)
  }
}
export const SaveFormat = { JPEG: 'jpeg', PNG: 'png' }
export const ImageManipulator = {
  manipulate(uri: string) {
    assert.ok(!removed.includes(uri), 'picker file removed before last encode')
    let size = { width: 4032, height: 3024 }
    references++
    return {
      resize(target: typeof size) {
        size = target
      },
      release() {
        references--
      },
      async renderAsync() {
        references++
        return {
          ...size,
          release() {
            references--
          },
          async saveAsync() {
            widths.push(size.width)
            return { ...size, uri: output, base64: encoded.shift() }
          },
        }
      },
    }
  },
}

test('zero or stale picker sizes never bypass the 1200px cap', async () => {
  for (const width of [0, 64]) {
    assets = [{ ...asset, width, height: width }]
    encoded = ['photo']
    removed.length = 0
    const shot = await capture.capture(false, () => {})
    assert.deepEqual(shot?.size, { width: 1200, height: 900 })
    assert.equal(shot?.original, 'data:image/jpeg;base64,photo')
    assert.deepEqual(removed, [output, input])
    assert.equal(references, 0)
  }
})

test('a large flat scan keeps its picker copy through both encodes', async () => {
  encoded = ['x'.repeat(8_000_000), 'smaller']
  await scan.scanWardrobe(false, () => {})
  assert.deepEqual(widths, [1800, 1200])
  assert.deepEqual(removed, [output, output, input])
  assert.equal(references, 0)
})

test('an already evicted cache file cannot discard a camera capture', async (t) => {
  const unlink = t.mock.method(File.prototype, 'delete', () => {
    throw new Error('file was evicted')
  })
  const shot = await capture.capture(true, () => {})
  assert.equal(shot?.original, 'data:image/jpeg;base64,photo')
  assert.equal(unlink.mock.callCount(), 2)
  assert.equal(references, 0)
})

test('unreadable results and interrupted batches also release temporary files', async () => {
  encoded = []
  await assert.rejects(
    capture.capture(false, () => {}),
    /Unreadable image/,
  )
  assert.deepEqual(removed, [output, input])
  assert.equal(references, 0)
  removed.length = 0
  assets.push({ ...asset, uri: input.replace('ABCDEF01', 'ABCDEF02') })
  await capture.captureMany(
    () => {},
    () => false,
  )
  assert.deepEqual(
    removed,
    assets.map((a) => a.uri),
  )
})

test('cleanup rejects originals, unrelated cache files and paths outside the Expo folder', () => {
  for (const uri of [
    'content://media/' + photo,
    'ph://' + photo,
    'file:///DCIM/ImagePicker/' + photo,
    cache + photo,
    cache + 'ImagePicker/user.jpg',
    cache + 'ImagePicker/../' + photo,
    cache + 'ImagePicker/%2e%2e%2f' + photo,
    cache + 'ImagePicker/nested/' + photo,
    input + '?version=1',
    output,
  ])
    files.releasePhoto(uri, 'ImagePicker')
  assert.deepEqual(removed, [])
})

test('the browser still revokes only object URLs', (t) => {
  const revoke = t.mock.method(URL, 'revokeObjectURL', () => {})
  releaseBrowserPhoto(input)
  releaseBrowserPhoto('data:image/jpeg;base64,photo')
  releaseBrowserPhoto('blob:photo')
  assert.deepEqual(
    revoke.mock.calls.map((call) => call.arguments),
    [['blob:photo']],
  )
})

// Restore only the marker from the moment Android interrupted the launch.
// The new JS runtime must obtain the images from Expo and wait for consent.
async function interrupt(mode: PickerMode) {
  let snapshot: [string, string][] = []
  await picker.launch(mode, async () => {
    snapshot = [...disk]
    return { canceled: true, assets: null }
  })
  assert.equal(disk.size, 0)
  assert.equal(snapshot.length, 1)
  const [key, raw] = snapshot[0]
  assert.deepEqual(Object.keys(JSON.parse(raw)).sort(), ['id', 'mode', 'proof', 'time'])
  assert.doesNotMatch(raw, /device-1|file:|http|photo|base64/)
  disk.set(key, raw)
  pending = { canceled: false, assets }
}

test('resumed camera and wardrobe photos stay local until approval and bypass the picker', async () => {
  for (const mode of ['shopping', 'single', 'flat', 'outfit'] as const) {
    encoded = ['photo']
    requests.length = removed.length = widths.length = 0
    await interrupt(mode)
    const [offer, repeated] = await Promise.all([picker.recover(), picker.recover()])
    assert.ok(offer)
    assert.equal(offer.mode, mode)
    assert.equal(offer, repeated)
    assert.equal(disk.size, 0)
    assert.deepEqual(requests, [])
    assert.deepEqual(widths, [])
    if (mode === 'flat' || mode === 'outfit')
      await scan.scanWardrobe(true, () => {}, mode, undefined, undefined, undefined, offer)
    else await capture.capture(true, () => {}, undefined, true, undefined, undefined, mode, offer)
    assert.equal((await repeated.take(mode)).canceled, true)
    assert.equal(await picker.recover(), undefined)
    assert.equal(launches, 0)
    assert.deepEqual(widths, [mode === 'flat' ? 1800 : 1200])
    assert.deepEqual(requests, [
      mode === 'flat' || mode === 'outfit' ? '/scan/' + mode : '/analyze/auto',
    ])
    assert.deepEqual(removed, [output, input])
  }
})

test('declining recovers no media and a confirmed batch stops before sending the next image', async () => {
  assets = [asset, other]
  await interrupt('batch')
  const offer = await picker.recover()
  assert.equal(offer?.count, 2)
  offer.discard()
  assert.equal((await offer.take('batch')).canceled, true)
  assert.deepEqual(requests, [])
  assert.deepEqual(removed, [input, other.uri])
  removed.length = 0
  await interrupt('batch')
  const batch = await picker.recover()
  assert.ok(batch)
  await capture.captureMany(
    () => {},
    () => requests.length === 0,
    undefined,
    undefined,
    batch,
  )
  assert.equal(launches, 0)
  assert.deepEqual(requests, ['/analyze/auto'])
  assert.deepEqual(removed, [output, input, other.uri])
})

test('invalid, modified, expired, guest and other-device markers are never offered', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  for (const reason of ['bad', 'wrongMode', 'late', 'future', 'guest', 'other']) {
    owner = 'device-1'
    pending = null
    await interrupt('single')
    const [[key, raw]] = disk
    if (reason === 'bad') disk.set(key, '{')
    if (reason === 'wrongMode') disk.set(key, raw.replace('single', 'flat'))
    if (reason === 'late') now += 300001
    if (reason === 'future') now -= 100
    if (reason === 'guest') owner = ''
    if (reason === 'other') owner = 'device-2'
    assert.equal(await picker.recover(), undefined)
    assert.equal(disk.size, 0)
  }
  assert.deepEqual(requests, [])
})

test('recovery checks the device again on consent and rejects malformed picker files', async () => {
  await interrupt('shopping')
  const offer = await picker.recover()
  assert.ok(offer)
  owner = 'other-device'
  assert.equal((await offer.take('shopping')).canceled, true)
  assert.deepEqual(removed, [input])
  await interrupt('batch')
  pending = { canceled: false, assets: [other, { ...asset, uri: 'content://media/photo' }] }
  assert.equal(await picker.recover(), undefined)
  assert.deepEqual(removed, [input, other.uri])
  assert.deepEqual(requests, [])
})

test('a fallback wins just once if the original native promise later completes', async () => {
  const started = Promise.withResolvers<void>()
  const finish = Promise.withResolvers<void>()
  const direct = picker.launch('single', async () => {
    started.resolve()
    await finish.promise
    return { canceled: false, assets: [other] }
  })
  await started.promise
  assert.equal(await picker.recover(), undefined)
  assert.equal(disk.size, 1)
  pending = { canceled: false, assets }
  const offer = await picker.recover()
  assert.ok(offer)
  finish.resolve()
  assert.equal((await direct).canceled, true)
  assert.deepEqual(removed, [other.uri])
  offer.discard()
  assert.deepEqual(removed, [other.uri, input])
})

test('nested sheets wait for the last close before checking for interrupted picks', () => {
  const closeFirst = trackPickerSheet()
  const closeSecond = trackPickerSheet()
  let checks = 0
  const stop = whenSheetsClose(() => checks++)
  closeSecond()
  assert.equal(hasPickerSheets(), true)
  assert.equal(checks, 0)
  closeFirst()
  assert.equal(hasPickerSheets(), false)
  assert.equal(checks, 1)
  stop()
})

test('normal launches clear older undelivered files and never restore an item replacement', async () => {
  pending = { canceled: false, assets: [other] }
  await picker.launch(undefined, async () => {
    assert.deepEqual(removed, [other.uri])
    assert.equal(disk.size, 0)
    return { canceled: true, assets: null }
  })
  await interrupt('single')
  pending = { code: 'ERR_BAD_FILE', message: 'unavailable' }
  assert.equal(await picker.recover(), undefined)
  assert.equal(disk.size, 0)
  assert.deepEqual(requests, [])
})

test('web and iOS launch immediately and have no recovery side effects', async () => {
  const action = standardPicker.launch('batch', launchImageLibraryAsync)
  assert.equal(launches, 1)
  assert.equal((await action).canceled, false)
  assert.equal(await standardPicker.recover(), undefined)
  assert.equal(disk.size, 0)
  assert.deepEqual(removed, [])
})
