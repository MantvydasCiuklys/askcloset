import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { before, beforeEach, test } from 'node:test'
import { releasePhoto as releaseBrowserPhoto } from '../src/photoFiles.web.ts'

// Run the real capture and scan paths with in-memory Expo and service adapters.
let capture: typeof import('../src/capture.ts')
let scan: typeof import('../src/scan.ts')
let files: typeof import('../src/photoFiles.ts')
before(async () => {
  const adapters = [
    'react-native',
    'expo-crypto',
    'expo-image-picker',
    'expo-image-manipulator',
    'expo-file-system',
    './service',
    './stillCamera',
  ]
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (adapters.includes(name)) return { url: import.meta.url, shortCircuit: true }
      return next(name.startsWith('./') ? name + '.ts' : name, context)
    },
  })
  try {
    capture = await import('../src/capture.ts')
    scan = await import('../src/scan.ts')
    files = await import('../src/photoFiles.ts')
  } finally {
    hooks.deregister()
  }
})

const cache = 'file:///data/user/0/app/cache/'
const photo = 'ABCDEF01-2934-4567-89AB-ABCDEF012345.HEIC'
const input = cache + 'ImagePicker/' + photo
const output = cache + 'ImageManipulator/01234567-89ab-4cde-b012-3456789abcde.jpg'
const asset = { uri: input, width: 0, height: 0 }
let assets = [asset]
let encoded: string[] = []
const removed: string[] = []
const widths: number[] = []
let references = 0

beforeEach(() => {
  assets = [asset]
  encoded = ['photo']
  removed.length = widths.length = references = 0
})

export const Platform = { OS: 'android' }
export const requirePhotoAccount = () => true
export const requestCameraPermissionsAsync = async () => ({ granted: true })
export const launchImageLibraryAsync = async () => ({ canceled: false, assets })
export const takeStillPhoto = launchImageLibraryAsync
export const api = async () => ({ json: async () => [] })
export const randomUUID = () => 'new-id'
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
